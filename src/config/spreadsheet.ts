/**
 * Google スプレッドシート掲載設定。
 * ID / gid は環境変数で上書き可能（Actions variables やローカル実行用）。
 */
export const SPREADSHEET_DEFAULTS = {
  spreadsheetId: "1junnM0Z9l1sBu72rWg-ksmKNTEWvdAzgcnB6ObaVvtQ",
  /** 未指定なら先頭シート。必要なら gid を設定する */
  gid: "" as string,
} as const;

export function resolveSpreadsheetConfig(
  env: Record<string, string | undefined> = process.env,
): { spreadsheetId: string; gid: string; csvUrl: string } {
  const spreadsheetId =
    env.JT_WORKS_SPREADSHEET_ID?.trim() || SPREADSHEET_DEFAULTS.spreadsheetId;
  const gid = env.JT_WORKS_SPREADSHEET_GID?.trim() || SPREADSHEET_DEFAULTS.gid;

  const params = new URLSearchParams({ format: "csv" });
  if (gid) params.set("gid", gid);

  return {
    spreadsheetId,
    gid,
    csvUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?${params.toString()}`,
  };
}

/**
 * ヘッダー照合用の正規化。
 * 絵文字・空白・記号を除き、列名変更に強くする。
 */
export function normalizeHeader(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "")
    .replace(/[\s_\-:/：]+/g, "")
    .toLowerCase();
}

/** 期待する列のエイリアス（正規化後のキーで照合） */
export const COLUMN_ALIASES = {
  title: ["タイトル", "title", "name", "作品名"],
  emoji: ["emoji", "絵文字"],
  url: ["リンクurl", "リンク", "url", "link", "作品url"],
  tags: ["タグ", "tags", "tag"],
  imageUrl: [
    "アイキャッチ画像url",
    "アイキャッチ",
    "画像url",
    "imageurl",
    "image",
    "eyecatch",
  ],
  description: ["概要", "説明", "description", "desc"],
} as const;

export type SheetColumnKey = keyof typeof COLUMN_ALIASES;
