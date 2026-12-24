import type { Category } from "../collectors/types";

/**
 * Topics → カテゴリの対応表。
 * 後から差し替えやすいよう設定として切り出す。
 * 先にマッチしたトピックを採用し、どれにも当てはまらなければ Others。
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
