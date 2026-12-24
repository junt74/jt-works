import { categorizeByEmoji } from "../config/categories";
import {
  COLUMN_ALIASES,
  normalizeHeader,
  resolveSpreadsheetConfig,
  type SheetColumnKey,
} from "../config/spreadsheet";
import { parseCsv } from "./csv";
import type { Work, WorksCollector } from "./types";

export interface SheetsCollectorOptions {
  spreadsheetId?: string;
  gid?: string;
  csvUrl?: string;
  fetchText?: (url: string) => Promise<string>;
}

function buildAliasLookup(): Map<string, SheetColumnKey> {
  const map = new Map<string, SheetColumnKey>();
  for (const [key, aliases] of Object.entries(COLUMN_ALIASES) as Array<
    [SheetColumnKey, readonly string[]]
  >) {
    for (const alias of aliases) {
      map.set(normalizeHeader(alias), key);
    }
  }
  return map;
}

export function mapHeaders(
  headers: string[],
): Partial<Record<SheetColumnKey, number>> {
  const lookup = buildAliasLookup();
  const result: Partial<Record<SheetColumnKey, number>> = {};
  headers.forEach((header, index) => {
    const key = lookup.get(normalizeHeader(header));
    if (key && result[key] === undefined) {
      result[key] = index;
    }
  });
  return result;
}

export function isAllowedHttpUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function splitTags(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[,、|/]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

export function parseSheetRows(csvText: string): {
  works: Work[];
  warnings: string[];
} {
  const table = parseCsv(csvText);
  const warnings: string[] = [];

  if (table.length === 0) {
    throw new Error("Spreadsheet CSV is empty");
  }

  const headers = table[0]!;
  const columns = mapHeaders(headers);

  if (columns.title === undefined || columns.url === undefined) {
    throw new Error(
      `Required columns not found (title/url). headers=${JSON.stringify(headers)}`,
    );
  }

  const works: Work[] = [];

  for (let i = 1; i < table.length; i += 1) {
    const row = table[i]!;
    const rowNumber = i + 1;
    const cell = (key: SheetColumnKey): string => {
      const idx = columns[key];
      if (idx === undefined) return "";
      return (row[idx] ?? "").trim();
    };

    const title = cell("title");
    const url = cell("url");
    const emoji = cell("emoji");
    const description = cell("description");
    const tagsRaw = cell("tags");
    const imageRaw = cell("imageUrl");

    if (!title && !url && !emoji && !description && !tagsRaw && !imageRaw) {
      // 完全な空行は静かにスキップ
      continue;
    }

    if (!title || !url) {
      warnings.push(
        `Row ${rowNumber}: skipped (missing title or url). title=${JSON.stringify(title)} url=${JSON.stringify(url)}`,
      );
      continue;
    }

    if (!isAllowedHttpUrl(url)) {
      warnings.push(
        `Row ${rowNumber}: skipped (url must be http/https). url=${JSON.stringify(url)}`,
      );
      continue;
    }

    const work: Work = {
      name: title,
      description,
      category: categorizeByEmoji(emoji),
      url,
      emoji: emoji || undefined,
      tags: splitTags(tagsRaw),
      sourcePublic: false,
    };

    if (imageRaw) {
      if (isAllowedHttpUrl(imageRaw)) {
        work.imageUrl = imageRaw.trim();
      } else {
        warnings.push(
          `Row ${rowNumber}: ignored invalid imageUrl ${JSON.stringify(imageRaw)}`,
        );
      }
    }

    works.push(work);
  }

  return { works, warnings };
}

export function createGoogleSheetsCollector(
  options: SheetsCollectorOptions = {},
): WorksCollector {
  const envConfig = resolveSpreadsheetConfig();
  const csvUrl =
    options.csvUrl ||
    (options.spreadsheetId
      ? resolveSpreadsheetConfig({
          JT_WORKS_SPREADSHEET_ID: options.spreadsheetId,
          JT_WORKS_SPREADSHEET_GID: options.gid,
        }).csvUrl
      : envConfig.csvUrl);

  const fetchText =
    options.fetchText ??
    (async (url: string) => {
      const res = await fetch(url, {
        headers: { "User-Agent": "jt-works-collector" },
        redirect: "follow",
      });
      if (!res.ok) {
        throw new Error(`Failed to fetch spreadsheet CSV: HTTP ${res.status}`);
      }
      return res.text();
    });

  return {
    id: "google-sheets",
    async collect(): Promise<Work[]> {
      const csvText = await fetchText(csvUrl);
      const { works, warnings } = parseSheetRows(csvText);
      for (const warning of warnings) {
        console.warn(`[google-sheets] ${warning}`);
      }
      if (works.length === 0) {
        throw new Error(
          "Spreadsheet produced 0 valid works (refusing empty catalog)",
        );
      }
      console.log(
        `[google-sheets] parsed ${works.length} works from ${csvUrl}`,
      );
      return works;
    },
  };
}
