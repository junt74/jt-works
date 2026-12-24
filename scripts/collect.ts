#!/usr/bin/env bun
/**
 * 作品情報を収集し public/data/works.json を生成する。
 *
 * 既定の情報源は Google スプレッドシート。
 * GitHub 自動収集は将来用にコードを残すが、ここでは使わない。
 *
 * Actions 向けに GITHUB_OUTPUT へ changed=true/false を書き出す。
 */
import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { LIVE_CATALOG_URL } from "../src/config/accounts";
import { resolveSpreadsheetConfig } from "../src/config/spreadsheet";
import {
  buildCatalog,
  catalogsContentEqual,
  createGoogleSheetsCollector,
  isValidCatalog,
  loadFallbackCatalog,
  normalizeCatalog,
} from "../src/collectors";

const OUT_PATH = path.join(
  import.meta.dir,
  "..",
  "public",
  "data",
  "works.json",
);

async function writeGithubOutput(changed: boolean): Promise<void> {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) return;
  await appendFile(outputPath, `changed=${changed ? "true" : "false"}\n`);
}

async function loadLiveCatalog(): Promise<ReturnType<
  typeof normalizeCatalog
> | null> {
  try {
    const res = await fetch(LIVE_CATALOG_URL, {
      headers: { Accept: "application/json", "User-Agent": "jt-works" },
    });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    if (!isValidCatalog(data) || data.works.length === 0) return null;
    return normalizeCatalog(data);
  } catch {
    return null;
  }
}

async function writeCatalog(catalog: unknown): Promise<void> {
  await mkdir(path.dirname(OUT_PATH), { recursive: true });
  await Bun.write(OUT_PATH, `${JSON.stringify(catalog, null, 2)}\n`);
}

async function main(): Promise<void> {
  const sheet = resolveSpreadsheetConfig();
  console.log(`[collect] source=google-sheets url=${sheet.csvUrl}`);

  const collector = createGoogleSheetsCollector({
    csvUrl: sheet.csvUrl,
  });

  try {
    const works = await collector.collect();
    const catalog = buildCatalog(works, collector.id, new Date().toISOString(), {
      preserveOrder: true,
    });

    const live = await loadLiveCatalog();
    if (live && catalogsContentEqual(live, catalog)) {
      // 内容が同じなら generatedAt だけ更新して再デプロイしない
      await writeCatalog(live);
      await writeGithubOutput(false);
      console.log(
        `[collect] unchanged (${live.works.length} works). Skipping deploy signal.`,
      );
      return;
    }

    await writeCatalog(catalog);
    await writeGithubOutput(true);
    console.log(
      `Collected ${catalog.works.length} works → ${OUT_PATH} (source=${catalog.source})`,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[collect] primary collection failed:", message);

    const fallback = await loadFallbackCatalog({
      localPath: OUT_PATH,
      liveUrl: LIVE_CATALOG_URL,
    });

    if (!fallback) {
      console.error(
        "[collect] No fallback catalog available. Aborting to protect the live site.",
      );
      await writeGithubOutput(false);
      process.exit(1);
    }

    await writeCatalog(fallback);
    // フォールバックは既存公開の維持なので変更なし扱い（空上書き防止）
    await writeGithubOutput(false);
    console.warn(
      `[collect] Wrote fallback catalog (${fallback.works.length} works, source=${fallback.source})`,
    );
  }
}

await main();
