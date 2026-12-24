import type { Category } from "../collectors/types";

/**
 * Topics → カテゴリの対応表（GitHub コレクター用。将来差し替え可能）。
 */
export const TOPIC_CATEGORY_RULES: ReadonlyArray<{
  topic: string;
  category: Category;
}> = [
  { topic: "game", category: "Games" },
  { topic: "games", category: "Games" },
  { topic: "tool", category: "Tools" },
  { topic: "tools", category: "Tools" },
  { topic: "utility", category: "Tools" },
  { topic: "experiment", category: "Experiments" },
  { topic: "experiments", category: "Experiments" },
  { topic: "prototype", category: "Experiments" },
];

/**
 * スプレッドシートの emoji → カテゴリ対応。
 * 後から差し替えやすいよう設定として切り出す。
 */
export const EMOJI_CATEGORY_RULES: ReadonlyArray<{
  emoji: string;
  category: Category;
}> = [
  { emoji: "🎮", category: "Games" },
  { emoji: "🔧", category: "Tools" },
  { emoji: "🧪", category: "Experiments" },
  { emoji: "⚗️", category: "Experiments" },
];

export const ALL_CATEGORIES: readonly Category[] = [
  "Games",
  "Tools",
  "Experiments",
  "Others",
] as const;

export function categorizeByTopics(
  topics: readonly string[] | undefined | null,
): Category {
  if (!topics || topics.length === 0) {
    return "Others";
  }

  const normalized = topics.map((t) => t.trim().toLowerCase());
  for (const rule of TOPIC_CATEGORY_RULES) {
    if (normalized.includes(rule.topic.toLowerCase())) {
      return rule.category;
    }
  }
  return "Others";
}

export function categorizeByEmoji(
  emoji: string | undefined | null,
): Category {
  if (!emoji) return "Others";
  const trimmed = emoji.trim();
  for (const rule of EMOJI_CATEGORY_RULES) {
    if (trimmed.includes(rule.emoji)) {
      return rule.category;
    }
  }
  return "Others";
}
