#!/usr/bin/env bun
/**
 * 作品情報を収集し public/data/works.json を生成する。
 * 収集が致命的に失敗した場合はフォールバックを試し、
 * それでもダメなら非ゼロ終了してデプロイを止める。
 *
 * アカウントごとの収集トークンが無い／失敗しても、
 * 公開リポジトリのみの収集にフォールバックして続行する。
 */
import { mkdir } from "node:fs/promises";
import path from "node:path";
import {
  GITHUB_ACCOUNTS,
  LIVE_CATALOG_URL,
} from "../src/config/accounts";
import {
  accountTokenEnvKey,
  resolveCollectToken,
  resolvePublicFallbackToken,
} from "../src/config/tokens";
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
  const tokensByAccount: Record<string, string | undefined> = {};
  for (const account of GITHUB_ACCOUNTS) {
    tokensByAccount[account] = resolveCollectToken(account);
    const key = accountTokenEnvKey(account);
    console.log(
      `[collect] ${account}: ${tokensByAccount[account] ? `token from ${tokensByAccount[account] === process.env.GH_COLLECT_TOKEN ? "GH_COLLECT_TOKEN" : key}` : "no collect token (public-only)"}`,
    );
  }

  const collector = createGitHubPagesCollector({
    accounts: GITHUB_ACCOUNTS,
    tokensByAccount,
    publicFallbackToken: resolvePublicFallbackToken(),
  });

  try {
    const works = await collector.collect();
    const catalog = buildCatalog(works, collector.id);

    // 収集結果が空で、かつライブ／ローカルに正常な一覧がある場合は上書きしない
    if (catalog.works.length === 0) {
      const fallback = await loadFallbackCatalog({
        localPath: OUT_PATH,
        liveUrl: LIVE_CATALOG_URL,
      });
      if (fallback) {
        await mkdir(path.dirname(OUT_PATH), { recursive: true });
        await Bun.write(OUT_PATH, JSON.stringify(fallback, null, 2) + "\n");
        console.warn(
          `[collect] Primary collection returned 0 works; kept fallback (${fallback.works.length} works, source=${fallback.source})`,
        );
        return;
      }
    }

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
