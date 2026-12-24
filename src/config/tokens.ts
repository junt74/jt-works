/**
 * アカウントごとの収集用トークン解決。
 *
 * 優先順位:
 * 1. GH_COLLECT_TOKEN_<ACCOUNT>（ハイフンはアンダースコア）
 *    例: junt74 → GH_COLLECT_TOKEN_JUNT74
 *        junt74-itch → GH_COLLECT_TOKEN_JUNT74_ITCH
 * 2. GH_COLLECT_TOKEN（全アカウント共通）
 *
 * Actions の GITHUB_TOKEN は他オーナーの非公開リポジトリを見られないため、
 * 非公開収集用には使わない（公開一覧のフォールバック用に別途渡す）。
 */
export function accountTokenEnvKey(account: string): string {
  return `GH_COLLECT_TOKEN_${account.toUpperCase().replace(/-/g, "_")}`;
}

export function resolveCollectToken(
  account: string,
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  const perAccount = env[accountTokenEnvKey(account)]?.trim();
  if (perAccount) return perAccount;

  const shared = env.GH_COLLECT_TOKEN?.trim();
  if (shared) return shared;

  return undefined;
}

export function resolvePublicFallbackToken(
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  return (
    env.GITHUB_TOKEN?.trim() ||
    env.GH_TOKEN?.trim() ||
    undefined
  );
}
