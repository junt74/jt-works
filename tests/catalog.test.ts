import { describe, expect, test } from "bun:test";
import {
  buildCatalog,
  isValidCatalog,
  loadFallbackCatalog,
  sortWorksByUpdatedDesc,
} from "../src/collectors/catalog";
import type { Work } from "../src/collectors/types";

const sample = (name: string, updatedAt: string): Work => ({
  name,
  description: "",
  category: "Others",
  url: `https://example.com/${name}/`,
  sourceUrl: `https://github.com/example/${name}`,
  updatedAt,
  owner: "example",
});

describe("sortWorksByUpdatedDesc", () => {
  test("orders by updatedAt descending", () => {
    const sorted = sortWorksByUpdatedDesc([
      sample("a", "2024-01-01T00:00:00Z"),
      sample("b", "2026-01-01T00:00:00Z"),
      sample("c", "2025-06-01T00:00:00Z"),
    ]);
    expect(sorted.map((w) => w.name)).toEqual(["b", "c", "a"]);
  });
});

describe("buildCatalog / isValidCatalog", () => {
  test("builds and validates catalogs", () => {
    const catalog = buildCatalog(
      [sample("x", "2026-01-01T00:00:00Z")],
      "test",
      "2026-01-02T00:00:00Z",
    );
    expect(isValidCatalog(catalog)).toBe(true);
    expect(catalog.works[0]?.name).toBe("x");
  });

  test("rejects invalid shapes", () => {
    expect(isValidCatalog(null)).toBe(false);
    expect(isValidCatalog({ generatedAt: "x", source: "y", works: [{}] })).toBe(
      false,
    );
  });
});

describe("loadFallbackCatalog", () => {
  test("prefers local non-empty catalog", async () => {
    const local = buildCatalog(
      [sample("local", "2026-01-01T00:00:00Z")],
      "github-pages",
    );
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

  test("uses live catalog when local is empty/missing", async () => {
    const live = buildCatalog(
      [sample("live", "2026-01-01T00:00:00Z")],
      "github-pages",
    );
    const result = await loadFallbackCatalog({
      localPath: "/tmp/missing.json",
      liveUrl: "https://example.com/works.json",
      readFile: async () => {
        throw new Error("missing");
      },
      fetchText: async () => JSON.stringify(live),
    });
    expect(result?.works[0]?.name).toBe("live");
    expect(result?.source.startsWith("fallback:live:")).toBe(true);
  });

  test("returns null when no usable fallback exists", async () => {
    const empty = buildCatalog([], "github-pages");
    const result = await loadFallbackCatalog({
      localPath: "/tmp/empty.json",
      liveUrl: "https://example.com/works.json",
      readFile: async () => JSON.stringify(empty),
      fetchText: async () => JSON.stringify(empty),
    });
    expect(result).toBeNull();
  });
});
