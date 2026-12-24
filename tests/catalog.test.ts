import { describe, expect, test } from "bun:test";
import {
  buildCatalog,
  catalogsContentEqual,
  isValidCatalog,
  loadFallbackCatalog,
  normalizeWork,
  sanitizeWorkForPublish,
  sortWorksByUpdatedDesc,
} from "../src/collectors/catalog";
import type { Work } from "../src/collectors/types";

const sample = (
  name: string,
  extras: Partial<Work> = {},
): Work => ({
  name,
  description: "",
  category: "Others",
  url: `https://example.com/${name}/`,
  ...extras,
});

describe("sortWorksByUpdatedDesc", () => {
  test("preserves order when updatedAt is absent", () => {
    const sorted = sortWorksByUpdatedDesc([
      sample("a"),
      sample("b"),
      sample("c"),
    ]);
    expect(sorted.map((w) => w.name)).toEqual(["a", "b", "c"]);
  });

  test("orders by updatedAt when present", () => {
    const sorted = sortWorksByUpdatedDesc([
      sample("a", { updatedAt: "2024-01-01T00:00:00Z" }),
      sample("b", { updatedAt: "2026-01-01T00:00:00Z" }),
    ]);
    expect(sorted.map((w) => w.name)).toEqual(["b", "a"]);
  });
});

describe("buildCatalog / fingerprint", () => {
  test("preserveOrder keeps sheet row order", () => {
    const catalog = buildCatalog(
      [sample("first"), sample("second")],
      "google-sheets",
      "2026-01-02T00:00:00Z",
      { preserveOrder: true },
    );
    expect(catalog.works.map((w) => w.name)).toEqual(["first", "second"]);
  });

  test("fingerprints ignore generatedAt", () => {
    const a = buildCatalog([sample("x")], "google-sheets", "2026-01-01T00:00:00Z", {
      preserveOrder: true,
    });
    const b = buildCatalog([sample("x")], "google-sheets", "2026-01-02T00:00:00Z", {
      preserveOrder: true,
    });
    expect(catalogsContentEqual(a, b)).toBe(true);
  });

  test("fingerprints detect content changes", () => {
    const a = buildCatalog([sample("x")], "google-sheets", undefined, {
      preserveOrder: true,
    });
    const b = buildCatalog(
      [sample("x", { description: "changed" })],
      "google-sheets",
      undefined,
      { preserveOrder: true },
    );
    expect(catalogsContentEqual(a, b)).toBe(false);
  });

  test("strips sourceUrl from private works", () => {
    const catalog = buildCatalog(
      [
        sample("secret", {
          sourcePublic: false,
          sourceUrl: "https://github.com/example/secret",
        }),
      ],
      "test",
    );
    expect(catalog.works[0]?.sourcePublic).toBe(false);
    expect(catalog.works[0]?.sourceUrl).toBeUndefined();
  });

  test("accepts legacy catalogs without sourcePublic", () => {
    const legacy = {
      generatedAt: "2026-01-01T00:00:00Z",
      source: "github-pages",
      works: [
        {
          name: "old",
          description: "",
          category: "Others",
          url: "https://example.com/old/",
          sourceUrl: "https://github.com/example/old",
          updatedAt: "2026-01-01T00:00:00Z",
          owner: "example",
        },
      ],
    };
    expect(isValidCatalog(legacy)).toBe(true);
    const normalized = normalizeWork(legacy.works[0] as Work);
    expect(normalized.sourcePublic).toBe(true);
  });

  test("rejects invalid shapes", () => {
    expect(isValidCatalog(null)).toBe(false);
    expect(isValidCatalog({ generatedAt: "x", source: "y", works: [{}] })).toBe(
      false,
    );
  });
});

describe("sanitizeWorkForPublish", () => {
  test("keeps sheet fields", () => {
    const work = sanitizeWorkForPublish(
      sample("a", {
        emoji: "🎮",
        tags: ["製作中"],
        imageUrl: "https://example.com/i.png",
        description: "概要",
      }),
    );
    expect(work.emoji).toBe("🎮");
    expect(work.tags).toEqual(["製作中"]);
    expect(work.imageUrl).toBe("https://example.com/i.png");
  });
});

describe("loadFallbackCatalog", () => {
  test("prefers local non-empty catalog", async () => {
    const local = buildCatalog([sample("local")], "google-sheets");
    const result = await loadFallbackCatalog({
      localPath: "/tmp/works.json",
      liveUrl: "https://example.com/works.json",
      readFile: async () => JSON.stringify(local),
      fetchText: async () => {
        throw new Error("should not fetch");
      },
    });
    expect(result?.works[0]?.name).toBe("local");
    expect(result?.source.startsWith("fallback:local:")).toBe(true);
  });

  test("returns null when no usable fallback exists", async () => {
    const empty = buildCatalog([], "google-sheets");
    const result = await loadFallbackCatalog({
      localPath: "/tmp/empty.json",
      liveUrl: "https://example.com/works.json",
      readFile: async () => JSON.stringify(empty),
      fetchText: async () => JSON.stringify(empty),
    });
    expect(result).toBeNull();
  });
});
