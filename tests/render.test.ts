import { describe, expect, test } from "bun:test";
import { filterWorks } from "../src/ui/render";
import type { Work } from "../src/collectors/types";

const works: Work[] = [
  {
    name: "a",
    description: "",
    category: "Games",
    url: "https://example.com/a/",
    emoji: "🎮",
    tags: ["製作中"],
  },
  {
    name: "b",
    description: "tool",
    category: "Tools",
    url: "https://example.com/b/",
    emoji: "🔧",
  },
];

describe("filterWorks", () => {
  test("returns all for All", () => {
    expect(filterWorks(works, "All")).toHaveLength(2);
  });

  test("filters by category", () => {
    expect(filterWorks(works, "Tools").map((w) => w.name)).toEqual(["b"]);
    expect(filterWorks(works, "Experiments")).toEqual([]);
  });
});
