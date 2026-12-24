import { categorizeByTopics } from "../config/categories";
import { EXCLUDED_REPOS } from "../config/accounts";
import { fetchJson, isUrlReachable, HttpError } from "./http";
import type { Work, WorksCollector } from "./types";

interface GitHubRepo {
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  homepage: string | null;
  private: boolean;
  archived: boolean;
  has_pages: boolean;
  pushed_at: string;
  owner: { login: string };
  topics?: string[];
}

interface GitHubPagesInfo {
  html_url?: string | null;
  cname?: string | null;
  status?: string | null;
}

export interface GitHubCollectorOptions {
  accounts: readonly string[];
  token?: string;
  /** テスト用に差し替え可能 */
  fetchJsonFn?: typeof fetchJson;
  isUrlReachableFn?: typeof isUrlReachable;
}

function parseLinkNext(linkHeader: string | null): string | null {
  if (!linkHeader) return null;
  for (const part of linkHeader.split(",")) {
    const match = part.match(/<([^>]+)>\s*;\s*rel="next"/);
    if (match) return match[1];
  }
  return null;
}

/**
 * owner が User か Organization か不明な場合に備え、
 * /users を試し、404 なら /orgs にフォールバックする。
 * 最初のページ取得結果も返すので二重リクエストを避ける。
 */
export async function listPublicRepos(
  account: string,
  token: string | undefined,
  fetchJsonFn: typeof fetchJson = fetchJson,
): Promise<GitHubRepo[]> {
  const query = "per_page=100&type=public&sort=updated&direction=desc";
  const userFirst = `https://api.github.com/users/${account}/repos?${query}`;
  const orgFirst = `https://api.github.com/orgs/${account}/repos?${query}`;

  let first: { data: GitHubRepo[]; headers: Headers };

  try {
    first = await fetchJsonFn<GitHubRepo[]>(userFirst, { token });
  } catch (err) {
    if (err instanceof HttpError && err.status === 404) {
      first = await fetchJsonFn<GitHubRepo[]>(orgFirst, { token });
    } else {
      // users が 404 以外でも org の可能性があるため試す
      try {
        first = await fetchJsonFn<GitHubRepo[]>(orgFirst, { token });
      } catch {
        throw err;
      }
    }
  }

  const repos: GitHubRepo[] = [...first.data];
  let url = parseLinkNext(first.headers.get("link"));

  while (url) {
    const { data, headers } = await fetchJsonFn<GitHubRepo[]>(url, { token });
    repos.push(...data);
    url = parseLinkNext(headers.get("link"));
  }

  return repos;
}

/** Pages の公開 URL を推定・取得する */
export async function resolvePagesUrl(
  repo: GitHubRepo,
  token: string | undefined,
  fetchJsonFn: typeof fetchJson = fetchJson,
): Promise<string | null> {
  const owner = repo.owner.login;

  if (token) {
    try {
      const { data } = await fetchJsonFn<GitHubPagesInfo>(
        `https://api.github.com/repos/${repo.full_name}/pages`,
        { token },
      );
      if (data.html_url) {
        return data.html_url.endsWith("/")
          ? data.html_url
          : `${data.html_url}/`;
      }
      if (data.cname) {
        return `https://${data.cname}/`;
      }
    } catch (err) {
      // Pages API は権限不足で 404 になることがある → 推定にフォールバック
      if (!(err instanceof HttpError && (err.status === 404 || err.status === 403))) {
        throw err;
      }
    }
  }

  // ユーザー／組織サイト本体
  if (repo.name.toLowerCase() === `${owner.toLowerCase()}.github.io`) {
    return `https://${owner}.github.io/`;
  }

  // homepage が github.io / カスタムドメインらしい場合は優先
  if (repo.homepage) {
    try {
      const home = new URL(repo.homepage);
      if (
        home.hostname.endsWith("github.io") ||
        home.protocol === "https:" ||
        home.protocol === "http:"
      ) {
        const normalized = home.toString().endsWith("/")
          ? home.toString()
          : `${home.toString()}/`;
        // github.io 以外の homepage は信頼しすぎない（ドキュメント用など）
        if (home.hostname.endsWith("github.io")) {
          return normalized;
        }
      }
    } catch {
      // ignore invalid homepage
    }
  }

  return `https://${owner}.github.io/${repo.name}/`;
}

export function isCandidateRepo(repo: GitHubRepo): boolean {
  if (repo.private) return false;
  if (repo.archived) return false;
  if (!repo.has_pages) return false;
  if (EXCLUDED_REPOS.has(repo.full_name)) return false;
  return true;
}

export function toWork(
  repo: GitHubRepo,
  pagesUrl: string,
): Work {
  return {
    name: repo.name,
    description: repo.description ?? "",
    category: categorizeByTopics(repo.topics),
    url: pagesUrl,
    sourceUrl: repo.html_url,
    updatedAt: repo.pushed_at,
    owner: repo.owner.login,
  };
}

export function createGitHubPagesCollector(
  options: GitHubCollectorOptions,
): WorksCollector {
  const fetchJsonFn = options.fetchJsonFn ?? fetchJson;
  const isUrlReachableFn = options.isUrlReachableFn ?? isUrlReachable;

  return {
    id: "github-pages",
    async collect(): Promise<Work[]> {
      const works: Work[] = [];
      const errors: string[] = [];

      for (const account of options.accounts) {
        let repos: GitHubRepo[];
        try {
          repos = await listPublicRepos(
            account,
            options.token,
            fetchJsonFn,
          );
        } catch (err) {
          const message =
            err instanceof Error ? err.message : String(err);
          errors.push(`Failed to list repos for ${account}: ${message}`);
          continue;
        }

        for (const repo of repos) {
          if (!isCandidateRepo(repo)) continue;

          let pagesUrl: string | null;
          try {
            pagesUrl = await resolvePagesUrl(
              repo,
              options.token,
              fetchJsonFn,
            );
          } catch (err) {
            const message =
              err instanceof Error ? err.message : String(err);
            errors.push(
              `Failed to resolve Pages URL for ${repo.full_name}: ${message}`,
            );
            continue;
          }

          if (!pagesUrl) continue;

          const ok = await isUrlReachableFn(pagesUrl);
          if (!ok) {
            errors.push(
              `Pages URL unreachable for ${repo.full_name}: ${pagesUrl}`,
            );
            continue;
          }

          works.push(toWork(repo, pagesUrl));
        }
      }

      // アカウント単位の一覧取得がすべて失敗した場合は致命的エラー
      if (works.length === 0 && errors.length > 0) {
        const listedAny = errors.every((e) =>
          e.startsWith("Pages URL unreachable"),
        );
        if (!listedAny) {
          // 一覧失敗や URL 解決失敗が含まれる場合、
          // 「候補ゼロ」と「収集失敗」を区別するため、一覧失敗があれば throw
          const hasListFailure = errors.some((e) =>
            e.startsWith("Failed to list repos"),
          );
          if (hasListFailure) {
            throw new Error(
              `GitHub collection failed:\n${errors.join("\n")}`,
            );
          }
        }
      }

      if (errors.length > 0) {
        console.warn("[github-pages] warnings:\n" + errors.join("\n"));
      }

      return works;
    },
  };
}
