import { describe, expect, test } from "bun:test";
import { categorizeByTopics } from "../src/config/categories";

describe("categorizeByTopics", () => {
  test("maps known topics to categories", () => {
    expect(categorizeByTopics(["game"])).toBe("Games");
    expect(categorizeByTopics(["tools", "misc"])).toBe("Tools");
    expect(categorizeByTopics(["prototype"])).toBe("Experiments");
  });

  test("is case-insensitive and trims", () => {
    expect(categorizeByTopics(["  GAME  "])).toBe("Games");
  });

  test("falls back to Others", () => {
    expect(categorizeByTopics([])).toBe("Others");
    expect(categorizeByTopics(undefined)).toBe("Others");
    expect(categorizeByTopics(["music"])).toBe("Others");
  });

  test("uses the first matching rule in config order", () => {
    expect(categorizeByTopics(["experiment", "game"])).toBe("Games");
  });
});
