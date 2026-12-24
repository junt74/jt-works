import type { Work, WorksCatalog } from "./types";

/** 更新日時がある場合は新しい順。無ければ元の順序を維持 */
export function sortWorksByUpdatedDesc(works: Work[]): Work[] {
  const hasUpdated = works.some((w) => w.updatedAt);
  if (!hasUpdated) return [...works];

  return [...works].sort((a, b) => {
    const aTime = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
    const bTime = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
    const diff = bTime - aTime;
    if (diff !== 0) return diff;
    return a.name.localeCompare(b.name);
  });
}

/** 公開 JSON 用に非公開ソース URL を落とす */
export function sanitizeWorkForPublish(work: Work): Work {
  const next: Work = {
    name: work.name,
    description: work.description,
    category: work.category,
    url: work.url,
  };
  if (work.emoji) next.emoji = work.emoji;
  if (work.tags && work.tags.length > 0) next.tags = [...work.tags];
  if (work.imageUrl) next.imageUrl = work.imageUrl;
  if (work.owner) next.owner = work.owner;
  if (work.updatedAt) next.updatedAt = work.updatedAt;

  if (work.sourcePublic) {
    next.sourcePublic = true;
    if (work.sourceUrl) next.sourceUrl = work.sourceUrl;
  } else if (work.sourcePublic === false) {
    next.sourcePublic = false;
  }

  return next;
}

export function buildCatalog(
  works: Work[],
  source: string,
  generatedAt = new Date().toISOString(),
  options: { preserveOrder?: boolean } = {},
): WorksCatalog {
  const ordered = options.preserveOrder
    ? [...works]
    : sortWorksByUpdatedDesc(works);
  return {
    generatedAt,
    source,
    works: ordered.map(sanitizeWorkForPublish),
  };
}

function isWorkShape(value: unknown): value is Work {
  if (!value || typeof value !== "object") return false;
  const work = value as Partial<Work> & { sourceUrl?: unknown };
  if (typeof work.name !== "string") return false;
  if (typeof work.description !== "string") return false;
  if (typeof work.category !== "string") return false;
  if (typeof work.url !== "string") return false;

  if (work.emoji !== undefined && typeof work.emoji !== "string") return false;
  if (work.imageUrl !== undefined && typeof work.imageUrl !== "string") {
    return false;
  }
  if (work.tags !== undefined) {
    if (!Array.isArray(work.tags) || !work.tags.every((t) => typeof t === "string")) {
      return false;
    }
  }

  if (typeof work.sourcePublic === "boolean") {
    if (work.sourcePublic) {
      return work.sourceUrl === undefined || typeof work.sourceUrl === "string";
    }
    return true;
  }

  // 旧形式（sourcePublic なし・sourceUrl あり）も許容
  if (work.sourceUrl !== undefined && typeof work.sourceUrl !== "string") {
    return false;
  }
  return true;
}

/** 旧カタログを新形式へ正規化 */
export function normalizeWork(work: Work): Work {
  if (typeof work.sourcePublic === "boolean") {
    return sanitizeWorkForPublish(work);
  }
  if (typeof work.sourceUrl === "string") {
    return sanitizeWorkForPublish({
      ...work,
      sourcePublic: true,
      sourceUrl: work.sourceUrl,
    });
  }
  return sanitizeWorkForPublish(work);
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
 * generatedAt を除いた掲載内容の正規化ペイロード。
 * 最終更新日時だけ変わって再デプロイしないための比較に使う。
 */
export function catalogContentPayload(catalog: WorksCatalog): unknown {
  return catalog.works.map((w) => ({
    name: w.name,
    description: w.description,
    category: w.category,
    url: w.url,
    emoji: w.emoji ?? "",
    tags: w.tags ?? [],
    imageUrl: w.imageUrl ?? "",
    sourcePublic: w.sourcePublic ?? false,
    sourceUrl: w.sourceUrl ?? "",
    owner: w.owner ?? "",
  }));
}

export function catalogContentFingerprint(catalog: WorksCatalog): string {
  return JSON.stringify(catalogContentPayload(catalog));
}

export function catalogsContentEqual(
  a: WorksCatalog,
  b: WorksCatalog,
): boolean {
  return catalogContentFingerprint(a) === catalogContentFingerprint(b);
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
