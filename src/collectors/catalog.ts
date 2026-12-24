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

/** 公開 JSON 用に非公開ソース URL を落とす */
export function sanitizeWorkForPublish(work: Work): Work {
  if (work.sourcePublic) {
    return {
      ...work,
      sourceUrl: work.sourceUrl,
    };
  }
  const { sourceUrl: _omit, ...rest } = work;
  return { ...rest, sourcePublic: false };
}

export function buildCatalog(
  works: Work[],
  source: string,
  generatedAt = new Date().toISOString(),
): WorksCatalog {
  return {
    generatedAt,
    source,
    works: sortWorksByUpdatedDesc(works).map(sanitizeWorkForPublish),
  };
}

function isWorkShape(value: unknown): value is Work {
  if (!value || typeof value !== "object") return false;
  const work = value as Partial<Work> & { sourceUrl?: unknown };
  if (typeof work.name !== "string") return false;
  if (typeof work.description !== "string") return false;
  if (typeof work.category !== "string") return false;
  if (typeof work.url !== "string") return false;
  if (typeof work.updatedAt !== "string") return false;
  if (typeof work.owner !== "string") return false;

  // 新形式
  if (typeof work.sourcePublic === "boolean") {
    if (work.sourcePublic) {
      return typeof work.sourceUrl === "string";
    }
    // 非公開: sourceUrl は無い／あっても公開データとしては無視する
    return true;
  }

  // 旧形式（sourcePublic なし・sourceUrl 必須）もフォールバック用に許容
  return typeof work.sourceUrl === "string";
}

/** 旧カタログを新形式へ正規化（UI・フォールバック両用） */
export function normalizeWork(work: Work): Work {
  if (typeof work.sourcePublic === "boolean") {
    return sanitizeWorkForPublish(work);
  }
  return {
    ...work,
    sourcePublic: true,
    sourceUrl: work.sourceUrl,
  };
}

export function normalizeCatalog(catalog: WorksCatalog): WorksCatalog {
  return {
    ...catalog,
    works: catalog.works.map(normalizeWork),
  };
}

export function isValidCatalog(value: unknown): value is WorksCatalog {
  if (!value || typeof value !== "object") return false;
  const c = value as Partial<WorksCatalog>;
  if (typeof c.generatedAt !== "string") return false;
  if (typeof c.source !== "string") return false;
  if (!Array.isArray(c.works)) return false;
  return c.works.every(isWorkShape);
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
          ...normalizeCatalog(parsed),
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
          ...normalizeCatalog(parsed),
          source: `fallback:live:${parsed.source}`,
        };
      }
    } catch {
      // continue
    }
  }

  return null;
}
