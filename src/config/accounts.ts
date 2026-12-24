/** 作品を収集する GitHub アカウント（user / org 両対応はコレクター側で解決） */
export const GITHUB_ACCOUNTS = ["junt74", "junt74-itch"] as const;

/** ポータル自身は一覧に載せない */
export const EXCLUDED_REPOS = new Set(["junt74/jt-works"]);

/** 公開中のカタログ（収集失敗時のフォールバック取得先） */
export const LIVE_CATALOG_URL =
  "https://junt74.github.io/jt-works/data/works.json";
