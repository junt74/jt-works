import { describe, expect, test } from "bun:test";
import {
  accountTokenEnvKey,
  resolveCollectToken,
  resolvePublicFallbackToken,
} from "../src/config/tokens";

describe("token resolution", () => {
  test("builds per-account env keys", () => {
    expect(accountTokenEnvKey("junt74")).toBe("GH_COLLECT_TOKEN_JUNT74");
    expect(accountTokenEnvKey("junt74-itch")).toBe(
      "GH_COLLECT_TOKEN_JUNT74_ITCH",
    );
  });

  test("prefers per-account token over shared", () => {
    const env = {
      GH_COLLECT_TOKEN_JUNT74_ITCH: "itch-token",
      GH_COLLECT_TOKEN: "shared-token",
    };
    expect(resolveCollectToken("junt74-itch", env)).toBe("itch-token");
    expect(resolveCollectToken("junt74", env)).toBe("shared-token");
  });

  test("returns undefined when no collect token is set", () => {
    expect(resolveCollectToken("junt74", {})).toBeUndefined();
  });

  test("resolves public fallback token", () => {
    expect(resolvePublicFallbackToken({ GITHUB_TOKEN: "gha" })).toBe("gha");
    expect(resolvePublicFallbackToken({ GH_TOKEN: "gh" })).toBe("gh");
    expect(resolvePublicFallbackToken({})).toBeUndefined();
  });
});
