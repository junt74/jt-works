/** ポータルで扱うカテゴリ（分類ルールは config 側で差し替え可能） */
export type Category = "Games" | "Tools" | "Experiments" | "Others";

/** 作品1件分の正規化データ（収集ソースに依存しない共通形） */
export interface Work {
  name: string;
  /** リポジトリ Description のみ。空なら空文字のまま */
  description: string;
  category: Category;
  /** 作品の公開 URL（GitHub Pages など） */
  url: string;
  /**
   * ソースが公開リポジトリかどうか。
   * false のときは公開 JSON に sourceUrl を含めない。
   */
  sourcePublic: boolean;
  /** 公開リポジトリのときのみ。非公開では省略する */
  sourceUrl?: string;
  /** ISO 8601（最終 push など） */
  updatedAt: string;
  owner: string;
}

/** ポータルが読み込むカタログ全体 */
export interface WorksCatalog {
  generatedAt: string;
  /** どの経路で生成されたか（collect / fallback など） */
  source: string;
  works: Work[];
}

/** 将来の収集ソースを差し替えるためのコレクター契約 */
export interface WorksCollector {
  readonly id: string;
  collect(): Promise<Work[]>;
}
