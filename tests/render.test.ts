import { describe, expect, test } from "bun:test";
import { filterWorks, primaryLinkLabel } from "../src/ui/render";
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

describe("primaryLinkLabel", () => {
  test("uses repository label for github.com URLs", () => {
    expect(
      primaryLinkLabel(
        "https://github.com/junt74-itch/reusable_ts_input_system",
      ),
    ).toBe("リポジトリを開く");
    expect(
      primaryLinkLabel(
        "https://www.github.com/junt74-itch/reusable_builtin_sfx",
      ),
    ).toBe("リポジトリを開く");
  });

  test("uses work label for github.io Pages and other hosts", () => {
    expect(
      primaryLinkLabel(
        "https://junt74-itch.github.io/phaserjs_duck_ear_training/",
      ),
    ).toBe("作品を開く");
    expect(primaryLinkLabel("https://github.io/something")).toBe("作品を開く");
    expect(primaryLinkLabel("https://example.com/game")).toBe("作品を開く");
  });

  test("does not treat gist.github.com as a repository listing link", () => {
    expect(primaryLinkLabel("https://gist.github.com/user/abc")).toBe(
      "作品を開く",
    );
  });

  test("falls back for invalid URLs", () => {
    expect(primaryLinkLabel("not-a-url")).toBe("作品を開く");
  });
});
