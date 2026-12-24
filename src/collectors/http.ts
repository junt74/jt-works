export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfterSec?: number,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export interface FetchJsonOptions {
  token?: string;
  timeoutMs?: number;
  accept?: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * GitHub REST 向けの JSON GET。
 * レート制限時は Retry-After / x-ratelimit-reset を尊重して再試行する。
 */
export async function fetchJson<T>(
  url: string,
  options: FetchJsonOptions = {},
  retries = 3,
): Promise<{ data: T; headers: Headers }> {
  const timeoutMs = options.timeoutMs ?? 20_000;
  let attempt = 0;

  while (true) {
    attempt += 1;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const headers: Record<string, string> = {
        Accept: options.accept ?? "application/vnd.github+json",
        "User-Agent": "jt-works-collector",
        "X-GitHub-Api-Version": "2022-11-28",
      };
      if (options.token) {
        headers.Authorization = `Bearer ${options.token}`;
      }

      const res = await fetch(url, {
        headers,
        signal: controller.signal,
      });

      if (res.status === 403 || res.status === 429) {
        const retryAfter = Number(res.headers.get("retry-after") ?? "");
        const reset = Number(res.headers.get("x-ratelimit-reset") ?? "");
        const waitSec =
          Number.isFinite(retryAfter) && retryAfter > 0
            ? retryAfter
            : Number.isFinite(reset)
              ? Math.max(1, reset - Math.floor(Date.now() / 1000))
              : 5;

        if (attempt <= retries) {
          await sleep(Math.min(waitSec, 60) * 1000);
          continue;
        }
        throw new HttpError(
          `Rate limited fetching ${url}`,
          res.status,
          waitSec,
        );
      }

      if (!res.ok) {
        throw new HttpError(
          `HTTP ${res.status} for ${url}`,
          res.status,
        );
      }

      const data = (await res.json()) as T;
      return { data, headers: res.headers };
    } catch (err) {
      if (err instanceof HttpError) throw err;
      if (attempt <= retries) {
        await sleep(500 * attempt);
        continue;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}

/** 公開 URL が実際に応答するか検証（2xx を成功とする） */
export async function isUrlReachable(
  url: string,
  timeoutMs = 12_000,
): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    // 一部サイトは HEAD を拒否するため、失敗時は GET にフォールバック
    let res = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: controller.signal,
    });
    if (res.status === 405 || res.status === 403 || res.status === 501) {
      res = await fetch(url, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
      });
    }
    return res.status >= 200 && res.status < 300;
  } catch {
    try {
      const res = await fetch(url, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
      });
      return res.status >= 200 && res.status < 300;
    } catch {
      return false;
    }
  } finally {
    clearTimeout(timer);
  }
}
