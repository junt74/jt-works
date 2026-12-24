import { describe, expect, test } from "bun:test";
import { filterWorks } from "../src/ui/render";
import type { Work } from "../src/collectors/types";

const works: Work[] = [
  {
    name: "a",
    description: "",
    category: "Games",
    url: "https://example.com/a/",
    sourcePublic: true,
    sourceUrl: "https://github.com/x/a",
    updatedAt: "2026-01-01T00:00:00Z",
    owner: "x",
  },
  {
    name: "b",
    description: "tool",
    category: "Tools",
    url: "https://example.com/b/",
    sourcePublic: false,
    updatedAt: "2026-01-02T00:00:00Z",
    owner: "x",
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
