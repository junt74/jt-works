#!/usr/bin/env bun
/**
 * 作品情報を収集し public/data/works.json を生成する。
 * 収集が致命的に失敗した場合はフォールバックを試し、
 * それでもダメなら非ゼロ終了してデプロイを止める。
 */
import { mkdir } from "node:fs/promises";
import path from "node:path";
import {
  GITHUB_ACCOUNTS,
  LIVE_CATALOG_URL,
} from "../src/config/accounts";
import {
  buildCatalog,
  createGitHubPagesCollector,
  loadFallbackCatalog,
} from "../src/collectors";

const OUT_PATH = path.join(
  import.meta.dir,
  "..",
  "public",
  "data",
  "works.json",
);

async function main(): Promise<void> {
  const token =
    process.env.GH_COLLECT_TOKEN ||
    process.env.GITHUB_TOKEN ||
    process.env.GH_TOKEN ||
    undefined;

  const collector = createGitHubPagesCollector({
    accounts: GITHUB_ACCOUNTS,
    token,
  });

  try {
    const works = await collector.collect();
    const catalog = buildCatalog(works, collector.id);

    await mkdir(path.dirname(OUT_PATH), { recursive: true });
    await Bun.write(OUT_PATH, JSON.stringify(catalog, null, 2) + "\n");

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
      process.exit(1);
    }

    await mkdir(path.dirname(OUT_PATH), { recursive: true });
    await Bun.write(OUT_PATH, JSON.stringify(fallback, null, 2) + "\n");
    console.warn(
      `[collect] Wrote fallback catalog (${fallback.works.length} works, source=${fallback.source})`,
    );
  }
}

await main();
