/** ポータルで扱うカテゴリ（分類ルールは config 側で差し替え可能） */
export type Category = "Games" | "Tools" | "Experiments" | "Others";

/** 作品1件分の正規化データ（収集ソースに依存しない共通形） */
export interface Work {
  name: string;
  /** 説明／概要。空なら空文字のまま（補完しない） */
  description: string;
  category: Category;
  /** 作品の公開 URL */
  url: string;
  /** スプレッドシートの emoji（任意） */
  emoji?: string;
  /** タグ（製作中 など） */
  tags?: string[];
  /** アイキャッチ画像 URL（http/https のみ） */
  imageUrl?: string;
  /**
   * ソースが公開リポジトリかどうか（GitHub コレクター用）。
   * スプレッドシート由来では通常 false / 未設定。
   */
  sourcePublic?: boolean;
  /** 公開リポジトリのソース URL（GitHub コレクター用） */
  sourceUrl?: string;
  /** GitHub オーナー名など（任意） */
  owner?: string;
  /** ISO 8601（任意。シートには無い） */
  updatedAt?: string;
}

/** ポータルが読み込むカタログ全体 */
export interface WorksCatalog {
  generatedAt: string;
  /** どの経路で生成されたか（google-sheets / github-pages / fallback など） */
  source: string;
  works: Work[];
}

/** 将来の収集ソースを差し替えるためのコレクター契約 */
export interface WorksCollector {
  readonly id: string;
  collect(): Promise<Work[]>;
}
