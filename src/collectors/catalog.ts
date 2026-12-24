import type { Work, WorksCatalog } from "./types";

/** 更新日時の新しい順で安定ソート */
export function sortWorksByUpdatedDesc(works: Work[]): Work[] {
  return [...works].sort((a, b) => {
    const diff =
      new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    if (diff !== 0) return diff;
    return a.name.localeCompare(b.name);
  });
}

export function buildCatalog(
  works: Work[],
  source: string,
  generatedAt = new Date().toISOString(),
): WorksCatalog {
  return {
    generatedAt,
    source,
    works: sortWorksByUpdatedDesc(works),
  };
}

export function isValidCatalog(value: unknown): value is WorksCatalog {
  if (!value || typeof value !== "object") return false;
  const c = value as Partial<WorksCatalog>;
  if (typeof c.generatedAt !== "string") return false;
  if (typeof c.source !== "string") return false;
  if (!Array.isArray(c.works)) return false;
  return c.works.every((w) => {
    if (!w || typeof w !== "object") return false;
    const work = w as Partial<Work>;
    return (
      typeof work.name === "string" &&
      typeof work.description === "string" &&
      typeof work.category === "string" &&
      typeof work.url === "string" &&
      typeof work.sourceUrl === "string" &&
      typeof work.updatedAt === "string" &&
      typeof work.owner === "string"
    );
  });
}

/**
 * 収集失敗時に既存の正常なカタログへフォールバックする。
 * 優先順位: ローカルファイル → 公開中のライブ URL
 */
export async function loadFallbackCatalog(options: {
  localPath?: string;
  liveUrl?: string;
  readFile?: (path: string) => Promise<string>;
  fetchText?: (url: string) => Promise<string>;
}): Promise<WorksCatalog | null> {
  const readFile =
    options.readFile ??
    (async (path: string) => {
      const file = Bun.file(path);
      if (!(await file.exists())) {
        throw new Error(`missing ${path}`);
      }
      return file.text();
    });

  const fetchText =
    options.fetchText ??
    (async (url: string) => {
      const res = await fetch(url, {
        headers: { Accept: "application/json", "User-Agent": "jt-works" },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.text();
    });

  if (options.localPath) {
    try {
      const text = await readFile(options.localPath);
      const parsed = JSON.parse(text) as unknown;
      if (isValidCatalog(parsed) && parsed.works.length > 0) {
        return {
          ...parsed,
          source: `fallback:local:${parsed.source}`,
        };
      }
    } catch {
      // continue
    }
  }

  if (options.liveUrl) {
    try {
      const text = await fetchText(options.liveUrl);
      const parsed = JSON.parse(text) as unknown;
      if (isValidCatalog(parsed) && parsed.works.length > 0) {
        return {
          ...parsed,
          source: `fallback:live:${parsed.source}`,
        };
      }
    } catch {
      // continue
    }
  }

  return null;
}
