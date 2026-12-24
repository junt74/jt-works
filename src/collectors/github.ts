import { categorizeByTopics } from "../config/categories";
import { EXCLUDED_REPOS } from "../config/accounts";
import { fetchJson, isUrlReachable, HttpError } from "./http";
import type { Work, WorksCollector } from "./types";

export interface GitHubRepo {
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
  public?: boolean | null;
}

export interface GitHubCollectorOptions {
  accounts: readonly string[];
  /** アカウントごとの収集トークン（非公開リポジトリ列挙用） */
  tokensByAccount?: Readonly<Record<string, string | undefined>>;
  /** 公開リポジトリ一覧用（GITHUB_TOKEN など）。非公開は見えない想定 */
  publicFallbackToken?: string;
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

async function paginateRepos(
  firstUrl: string,
  token: string | undefined,
  fetchJsonFn: typeof fetchJson,
): Promise<GitHubRepo[]> {
  const repos: GitHubRepo[] = [];
  let url: string | null = firstUrl;

  while (url) {
    const { data, headers } = await fetchJsonFn<GitHubRepo[]>(url, { token });
    repos.push(...data);
    url = parseLinkNext(headers.get("link"));
  }

  return repos;
}

/** owner が Organization かどうか（404 なら User 扱い） */
export async function isOrganizationAccount(
  account: string,
  token: string | undefined,
  fetchJsonFn: typeof fetchJson = fetchJson,
): Promise<boolean> {
  try {
    await fetchJsonFn<{ login: string }>(
      `https://api.github.com/orgs/${account}`,
      { token, timeoutMs: 15_000 },
    );
    return true;
  } catch (err) {
    if (err instanceof HttpError && err.status === 404) {
      return false;
    }
    // org 判定に失敗した場合は users エンドポイント側に寄せる
    return false;
  }
}

/**
 * 公開リポジトリのみ列挙。
 * User / Organization の両エンドポイントに対応。
 */
export async function listPublicRepos(
  account: string,
  token: string | undefined,
  fetchJsonFn: typeof fetchJson = fetchJson,
): Promise<GitHubRepo[]> {
  const query = "per_page=100&type=public&sort=updated&direction=desc";
  const userFirst = `https://api.github.com/users/${account}/repos?${query}`;
  const orgFirst = `https://api.github.com/orgs/${account}/repos?${query}`;

  try {
    return await paginateRepos(userFirst, token, fetchJsonFn);
  } catch (err) {
    if (err instanceof HttpError && err.status === 404) {
      return paginateRepos(orgFirst, token, fetchJsonFn);
    }
    try {
      return await paginateRepos(orgFirst, token, fetchJsonFn);
    } catch {
      throw err;
    }
  }
}

/**
 * トークン付きで非公開を含むリポジトリを列挙する。
 * - Organization: GET /orgs/{org}/repos?type=all
 * - User: GET /user/repos?affiliation=owner を owner でフィルタ
 */
export async function listReposIncludingPrivate(
  account: string,
  token: string,
  fetchJsonFn: typeof fetchJson = fetchJson,
): Promise<GitHubRepo[]> {
  const isOrg = await isOrganizationAccount(account, token, fetchJsonFn);

  if (isOrg) {
    const query = "per_page=100&type=all&sort=updated&direction=desc";
    return paginateRepos(
      `https://api.github.com/orgs/${account}/repos?${query}`,
      token,
      fetchJsonFn,
    );
  }

  const query =
    "per_page=100&affiliation=owner&visibility=all&sort=updated&direction=desc";
  const repos = await paginateRepos(
    `https://api.github.com/user/repos?${query}`,
    token,
    fetchJsonFn,
  );
  const needle = account.toLowerCase();
  return repos.filter((r) => r.owner.login.toLowerCase() === needle);
}

/**
 * アカウント単位のリポジトリ一覧。
 * 収集トークンがあれば非公開込み。失敗時は公開のみへフォールバック（失敗させない）。
 */
export async function listReposForAccount(
  account: string,
  collectToken: string | undefined,
  publicFallbackToken: string | undefined,
  fetchJsonFn: typeof fetchJson = fetchJson,
): Promise<{ repos: GitHubRepo[]; mode: "all" | "public" }> {
  if (collectToken) {
    try {
      const repos = await listReposIncludingPrivate(
        account,
        collectToken,
        fetchJsonFn,
      );
      return { repos, mode: "all" };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn(
        `[github-pages] private listing failed for ${account}, falling back to public: ${message}`,
      );
    }
  }

  const repos = await listPublicRepos(
    account,
    collectToken || publicFallbackToken,
    fetchJsonFn,
  );
  return { repos, mode: "public" };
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
      if (
        !(err instanceof HttpError && (err.status === 404 || err.status === 403))
      ) {
        throw err;
      }
    }
  }

  // ユーザー／組織サイト本体
  if (repo.name.toLowerCase() === `${owner.toLowerCase()}.github.io`) {
    return `https://${owner}.github.io/`;
  }

  // homepage が github.io の場合は優先
  if (repo.homepage) {
    try {
      const home = new URL(repo.homepage);
      if (home.hostname.endsWith("github.io")) {
        return home.toString().endsWith("/")
          ? home.toString()
          : `${home.toString()}/`;
      }
    } catch {
      // ignore invalid homepage
    }
  }

  return `https://${owner}.github.io/${repo.name}/`;
}

/** アーカイブ・Pages 無効・ポータル自身を除外。非公開も候補に含める */
export function isCandidateRepo(repo: GitHubRepo): boolean {
  if (repo.archived) return false;
  if (!repo.has_pages) return false;
  if (EXCLUDED_REPOS.has(repo.full_name)) return false;
  return true;
}

export function toWork(repo: GitHubRepo, pagesUrl: string): Work {
  const sourcePublic = !repo.private;
  const work: Work = {
    name: repo.name,
    description: repo.description ?? "",
    category: categorizeByTopics(repo.topics),
    url: pagesUrl,
    sourcePublic,
    updatedAt: repo.pushed_at,
    owner: repo.owner.login,
  };
  if (sourcePublic) {
    work.sourceUrl = repo.html_url;
  }
  return work;
}

export function createGitHubPagesCollector(
  options: GitHubCollectorOptions,
): WorksCollector {
  const fetchJsonFn = options.fetchJsonFn ?? fetchJson;
  const isUrlReachableFn = options.isUrlReachableFn ?? isUrlReachable;
  const tokensByAccount = options.tokensByAccount ?? {};

  return {
    id: "github-pages",
    async collect(): Promise<Work[]> {
      const works: Work[] = [];
      const errors: string[] = [];
      let anyListSuccess = false;

      for (const account of options.accounts) {
        const collectToken = tokensByAccount[account];
        let repos: GitHubRepo[];
        let mode: "all" | "public";

        try {
          const listed = await listReposForAccount(
            account,
            collectToken,
            options.publicFallbackToken,
            fetchJsonFn,
          );
          repos = listed.repos;
          mode = listed.mode;
          anyListSuccess = true;
          console.log(
            `[github-pages] ${account}: listed ${repos.length} repos (mode=${mode})`,
          );
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          errors.push(`Failed to list repos for ${account}: ${message}`);
          continue;
        }

        // Pages API 用トークン（収集トークン優先、なければ公開フォールバック）
        const pagesToken = collectToken || options.publicFallbackToken;

        for (const repo of repos) {
          if (!isCandidateRepo(repo)) continue;

          let pagesUrl: string | null;
          try {
            pagesUrl = await resolvePagesUrl(repo, pagesToken, fetchJsonFn);
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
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

      if (!anyListSuccess && errors.length > 0) {
        throw new Error(`GitHub collection failed:\n${errors.join("\n")}`);
      }

      if (errors.length > 0) {
        console.warn("[github-pages] warnings:\n" + errors.join("\n"));
      }

      return works;
    },
  };
}
