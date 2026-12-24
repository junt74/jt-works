import { describe, expect, test } from "bun:test";
import { parseCsv } from "../src/collectors/csv";
import {
  isAllowedHttpUrl,
  mapHeaders,
  parseSheetRows,
  splitTags,
} from "../src/collectors/sheets";
import { normalizeHeader } from "../src/config/spreadsheet";
import { categorizeByEmoji } from "../src/config/categories";

describe("normalizeHeader / mapHeaders", () => {
  test("strips emoji and spaces for matching", () => {
    expect(normalizeHeader("🔗リンクURL")).toBe("リンクurl");
    expect(normalizeHeader("タイトル")).toBe("タイトル");
  });

  test("maps sheet headers including emoji column names", () => {
    const mapped = mapHeaders([
      "タイトル",
      "emoji",
      "🔗リンクURL",
      "タグ",
      "アイキャッチ画像URL",
      "概要",
    ]);
    expect(mapped.title).toBe(0);
    expect(mapped.emoji).toBe(1);
    expect(mapped.url).toBe(2);
    expect(mapped.tags).toBe(3);
    expect(mapped.imageUrl).toBe(4);
    expect(mapped.description).toBe(5);
  });
});

describe("parseCsv", () => {
  test("parses quoted commas and newlines", () => {
    const rows = parseCsv('a,b\n"c,d","e""f"\n');
    expect(rows).toEqual([
      ["a", "b"],
      ["c,d", 'e"f'],
    ]);
  });
});

describe("parseSheetRows", () => {
  const header =
    "タイトル,emoji,🔗リンクURL,タグ,アイキャッチ画像URL,概要";

  test("parses valid rows in sheet order", () => {
    const csv = [
      header,
      "Alpha,🎮,https://example.com/a/,製作中,,hello",
      "Beta,🔧,https://example.com/b/,,,tool",
    ].join("\n");
    const { works, warnings } = parseSheetRows(csv);
    expect(warnings).toEqual([]);
    expect(works.map((w) => w.name)).toEqual(["Alpha", "Beta"]);
    expect(works[0]?.category).toBe("Games");
    expect(works[0]?.tags).toEqual(["製作中"]);
    expect(works[1]?.category).toBe("Tools");
    expect(works[1]?.description).toBe("tool");
  });

  test("skips invalid rows with warnings", () => {
    const csv = [
      header,
      ",🎮,,,,",
      "NoUrl,🎮,,,,x",
      "BadUrl,🎮,javascript:alert(1),,,x",
      "Ok,🔧,https://example.com/ok/,,,",
    ].join("\n");
    const { works, warnings } = parseSheetRows(csv);
    expect(works).toHaveLength(1);
    expect(works[0]?.name).toBe("Ok");
    expect(warnings.length).toBeGreaterThanOrEqual(2);
  });

  test("throws when required columns are missing", () => {
    expect(() => parseSheetRows("foo,bar\n1,2\n")).toThrow(/Required columns/);
  });

  test("keeps empty overview empty", () => {
    const csv = `${header}\nTitle,🔧,https://example.com/t/,,,\n`;
    const { works } = parseSheetRows(csv);
    expect(works[0]?.description).toBe("");
  });
});

describe("helpers", () => {
  test("isAllowedHttpUrl", () => {
    expect(isAllowedHttpUrl("https://example.com")).toBe(true);
    expect(isAllowedHttpUrl("http://example.com")).toBe(true);
    expect(isAllowedHttpUrl("ftp://example.com")).toBe(false);
    expect(isAllowedHttpUrl("not a url")).toBe(false);
  });

  test("splitTags", () => {
    expect(splitTags("製作中, alpha、beta")).toEqual([
      "製作中",
      "alpha",
      "beta",
    ]);
  });

  test("categorizeByEmoji", () => {
    expect(categorizeByEmoji("🎮")).toBe("Games");
    expect(categorizeByEmoji("🔧")).toBe("Tools");
    expect(categorizeByEmoji("🧪")).toBe("Experiments");
    expect(categorizeByEmoji("❓")).toBe("Others");
  });
});
