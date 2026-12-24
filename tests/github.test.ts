import { describe, expect, test } from "bun:test";
import {
  isCandidateRepo,
  listReposForAccount,
  resolvePagesUrl,
  toWork,
} from "../src/collectors/github";
import { fetchJson, HttpError } from "../src/collectors/http";

type FetchJson = typeof fetchJson;

function repo(overrides: Record<string, unknown> = {}) {
  return {
    name: "demo",
    full_name: "junt74/demo",
    description: "hello",
    html_url: "https://github.com/junt74/demo",
    homepage: null,
    private: false,
    archived: false,
    has_pages: true,
    pushed_at: "2026-01-01T00:00:00Z",
    owner: { login: "junt74" },
    topics: ["tools"],
    ...overrides,
  } as Parameters<typeof isCandidateRepo>[0];
}

describe("isCandidateRepo", () => {
  test("accepts public and private non-archived pages repos", () => {
    expect(isCandidateRepo(repo())).toBe(true);
    expect(isCandidateRepo(repo({ private: true }))).toBe(true);
  });

  test("rejects archived, non-pages, and the portal itself", () => {
    expect(isCandidateRepo(repo({ archived: true }))).toBe(false);
    expect(isCandidateRepo(repo({ has_pages: false }))).toBe(false);
    expect(
      isCandidateRepo(
        repo({ full_name: "junt74/jt-works", name: "jt-works" }),
      ),
    ).toBe(false);
  });
});

describe("resolvePagesUrl", () => {
  test("uses Pages API html_url when available", async () => {
    const stub: FetchJson = (async () => ({
      data: { html_url: "https://junt74.github.io/demo" },
      headers: new Headers(),
    })) as FetchJson;
    const url = await resolvePagesUrl(repo(), "token", stub);
    expect(url).toBe("https://junt74.github.io/demo/");
  });

  test("falls back to constructed project URL", async () => {
    const stub: FetchJson = (async () => {
      throw new Error("should not call");
    }) as FetchJson;
    const url = await resolvePagesUrl(repo(), undefined, stub);
    expect(url).toBe("https://junt74.github.io/demo/");
  });

  test("handles user site repository name", async () => {
    const stub: FetchJson = (async () => {
      throw new Error("should not call");
    }) as FetchJson;
    const url = await resolvePagesUrl(
      repo({
        name: "junt74.github.io",
        full_name: "junt74/junt74.github.io",
      }),
      undefined,
      stub,
    );
    expect(url).toBe("https://junt74.github.io/");
  });

  test("uses cname from Pages API", async () => {
    const stub: FetchJson = (async () => ({
      data: { cname: "works.example.com" },
      headers: new Headers(),
    })) as FetchJson;
    const url = await resolvePagesUrl(repo(), "token", stub);
    expect(url).toBe("https://works.example.com/");
  });

  test("ignores Pages API 404 and falls back", async () => {
    const stub: FetchJson = (async () => {
      throw new HttpError("missing", 404);
    }) as FetchJson;
    const url = await resolvePagesUrl(repo(), "token", stub);
    expect(url).toBe("https://junt74.github.io/demo/");
  });

  test("prefers github.io homepage when present", async () => {
    const stub: FetchJson = (async () => {
      throw new Error("should not call");
    }) as FetchJson;
    const url = await resolvePagesUrl(
      repo({ homepage: "https://junt74.github.io/custom-demo" }),
      undefined,
      stub,
    );
    expect(url).toBe("https://junt74.github.io/custom-demo/");
  });
});

describe("toWork", () => {
  test("keeps empty description empty and maps topics", () => {
    const work = toWork(
      repo({ description: null, topics: ["game"] }),
      "https://junt74.github.io/demo/",
    );
    expect(work.description).toBe("");
    expect(work.category).toBe("Games");
    expect(work.name).toBe("demo");
    expect(work.owner).toBe("junt74");
    expect(work.sourcePublic).toBe(true);
    expect(work.sourceUrl).toBe("https://github.com/junt74/demo");
  });

  test("omits sourceUrl for private repositories", () => {
    const work = toWork(
      repo({ private: true, html_url: "https://github.com/junt74/secret" }),
      "https://junt74.github.io/demo/",
    );
    expect(work.sourcePublic).toBe(false);
    expect(work.sourceUrl).toBeUndefined();
  });
});

describe("listReposForAccount", () => {
  test("falls back to public listing when private listing fails", async () => {
    const calls: string[] = [];
    const stub: FetchJson = (async (url: string) => {
      calls.push(url);
      if (url.includes("/orgs/junt74-itch") && !url.includes("/repos")) {
        return {
          data: { login: "junt74-itch" },
          headers: new Headers(),
        };
      }
      if (url.includes("/orgs/junt74-itch/repos") && url.includes("type=all")) {
        throw new HttpError("forbidden", 403);
      }
      if (url.includes("/users/junt74-itch/repos") || url.includes("type=public")) {
        return {
          data: [
            {
              name: "public-only",
              full_name: "junt74-itch/public-only",
              description: "",
              html_url: "https://github.com/junt74-itch/public-only",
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
      }
      throw new HttpError(`unexpected ${url}`, 500);
    }) as FetchJson;

    const result = await listReposForAccount(
      "junt74-itch",
      "bad-token",
      undefined,
      stub,
    );
    expect(result.mode).toBe("public");
    expect(result.repos.map((r) => r.name)).toEqual(["public-only"]);
  });
});
