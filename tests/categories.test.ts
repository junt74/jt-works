import { describe, expect, test } from "bun:test";
import {
  categorizeByEmoji,
  categorizeByTopics,
} from "../src/config/categories";

describe("categorizeByTopics", () => {
  test("maps known topics to categories", () => {
    expect(categorizeByTopics(["game"])).toBe("Games");
    expect(categorizeByTopics(["tools", "misc"])).toBe("Tools");
    expect(categorizeByTopics(["prototype"])).toBe("Experiments");
  });

  test("falls back to Others", () => {
    expect(categorizeByTopics([])).toBe("Others");
    expect(categorizeByTopics(["music"])).toBe("Others");
  });
});

describe("categorizeByEmoji", () => {
  test("maps emoji to categories", () => {
    expect(categorizeByEmoji("🎮")).toBe("Games");
    expect(categorizeByEmoji("🔧")).toBe("Tools");
    expect(categorizeByEmoji("")).toBe("Others");
  });
});
