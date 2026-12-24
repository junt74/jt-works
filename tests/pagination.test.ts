import { describe, expect, test } from "bun:test";
import { listPublicRepos } from "../src/collectors/github";
import type { fetchJson } from "../src/collectors/http";

type FetchJson = typeof fetchJson;

describe("listPublicRepos pagination", () => {
  test("follows Link rel=next across pages", async () => {
    const calls: string[] = [];
    const stub: FetchJson = (async (url: string) => {
      calls.push(url);
      if (url.includes("page=2") || url.includes("repos?page=2")) {
        return {
          data: [
            {
              name: "second",
              full_name: "junt74/second",
              description: "",
              html_url: "https://github.com/junt74/second",
              homepage: null,
              private: false,
              archived: false,
              has_pages: true,
              pushed_at: "2026-01-02T00:00:00Z",
              owner: { login: "junt74" },
              topics: [],
            },
          ],
          headers: new Headers(),
        };
      }
      return {
        data: [
          {
            name: "first",
            full_name: "junt74/first",
            description: "",
            html_url: "https://github.com/junt74/first",
            homepage: null,
            private: false,
            archived: false,
            has_pages: true,
            pushed_at: "2026-01-01T00:00:00Z",
            owner: { login: "junt74" },
            topics: [],
          },
        ],
        headers: new Headers({
          link: '<https://api.github.com/users/junt74/repos?page=2>; rel="next"',
        }),
      };
    }) as FetchJson;

    const repos = await listPublicRepos("junt74", undefined, stub);
    expect(repos.map((r) => r.name)).toEqual(["first", "second"]);
    expect(calls.length).toBe(2);
  });

  test("falls back to orgs endpoint on users 404", async () => {
    const calls: string[] = [];
    const stub: FetchJson = (async (url: string) => {
      calls.push(url);
      if (url.includes("/users/")) {
        const { HttpError } = await import("../src/collectors/http");
        throw new HttpError("not found", 404);
      }
      return {
        data: [
          {
            name: "org-repo",
            full_name: "junt74-itch/org-repo",
            description: "x",
            html_url: "https://github.com/junt74-itch/org-repo",
            homepage: null,
            private: false,
            archived: false,
            has_pages: true,
            pushed_at: "2026-01-01T00:00:00Z",
            owner: { login: "junt74-itch" },
            topics: [],
          },
        ],
        headers: new Headers(),
      };
    }) as FetchJson;

    const repos = await listPublicRepos("junt74-itch", undefined, stub);
    expect(repos).toHaveLength(1);
    expect(calls.some((u) => u.includes("/orgs/junt74-itch/"))).toBe(true);
  });
});
