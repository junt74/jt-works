import type { Category, Work, WorksCatalog } from "../collectors/types";
import { ALL_CATEGORIES } from "../config/categories";

export type FilterValue = "All" | Category;

/**
 * 主リンクの文言。
 * github.com のリポジトリ URL のみ「リポジトリを開く」。
 * github.io（Pages）などそれ以外は「作品を開く」。
 */
export function primaryLinkLabel(url: string): string {
  try {
    const host = new URL(url).hostname.toLowerCase();
    // github.com 本体のみ。*.github.io や gist.github.com 等は作品扱い
    if (host === "github.com" || host === "www.github.com") {
      return "リポジトリを開く";
    }
  } catch {
    // 不正 URL は従来文言にフォールバック
  }
  return "作品を開く";
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("ja-JP", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function filterWorks(
  works: Work[],
  filter: FilterValue,
): Work[] {
  if (filter === "All") return works;
  return works.filter((w) => w.category === filter);
}

export function renderMeta(
  el: HTMLElement,
  catalog: WorksCatalog,
  visibleCount: number,
): void {
  el.textContent = `掲載 ${visibleCount} / ${catalog.works.length} 件 · 最終更新 ${formatDateTime(catalog.generatedAt)}`;
}

export function renderFilters(
  container: HTMLElement,
  active: FilterValue,
  onChange: (next: FilterValue) => void,
): void {
  const options: FilterValue[] = ["All", ...ALL_CATEGORIES];
  container.replaceChildren();

  for (const option of options) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "filter-button";
    button.textContent = option === "All" ? "すべて" : option;
    button.setAttribute("aria-pressed", String(option === active));
    button.addEventListener("click", () => onChange(option));
    container.append(button);
  }
}

function createCard(work: Work): HTMLElement {
  const article = document.createElement("article");
  article.className = "work-card";

  if (work.imageUrl) {
    const media = document.createElement("div");
    media.className = "work-card__media";
    const img = document.createElement("img");
    img.className = "work-card__image";
    img.src = work.imageUrl;
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    media.append(img);
    article.append(media);
  }

  const title = document.createElement("h2");
  title.className = "work-card__title";
  // textContent でエスケープ相当の安全な描画
  title.textContent = work.emoji
    ? `${work.emoji} ${work.name}`
    : work.name;

  const category = document.createElement("p");
  category.className = "work-card__category";
  category.textContent = work.owner
    ? `${work.category} · ${work.owner}`
    : work.category;

  if (work.tags && work.tags.length > 0) {
    const tags = document.createElement("ul");
    tags.className = "work-card__tags";
    for (const tag of work.tags) {
      const item = document.createElement("li");
      item.className = "work-card__tag";
      item.textContent = tag;
      tags.append(item);
    }
    article.append(title, category, tags);
  } else {
    article.append(title, category);
  }

  const description = document.createElement("p");
  description.className = "work-card__description";
  if (work.description.trim() === "") {
    description.classList.add("is-empty");
    description.textContent = "説明文なし";
  } else {
    description.textContent = work.description;
  }
  article.append(description);

  if (work.updatedAt) {
    const updated = document.createElement("p");
    updated.className = "work-card__updated";
    updated.textContent = `更新: ${formatDateTime(work.updatedAt)}`;
    article.append(updated);
  }

  const actions = document.createElement("div");
  actions.className = "work-card__actions";

  const openWork = document.createElement("a");
  openWork.className = "button-link button-link--primary";
  openWork.href = work.url;
  openWork.target = "_blank";
  openWork.rel = "noopener noreferrer";
  const label = primaryLinkLabel(work.url);
  openWork.textContent = label;
  openWork.setAttribute("aria-label", label);
  actions.append(openWork);

  // GitHub 収集由来の公開ソースがある場合のみ（シート既定では出さない）
  if (work.sourcePublic && work.sourceUrl) {
    const openSource = document.createElement("a");
    openSource.className = "button-link";
    openSource.href = work.sourceUrl;
    openSource.target = "_blank";
    openSource.rel = "noopener noreferrer";
    openSource.textContent = "ソースを開く";
    actions.append(openSource);
  }

  article.append(actions);
  return article;
}

export function renderWorks(container: HTMLElement, works: Work[]): void {
  container.replaceChildren();
  for (const work of works) {
    container.append(createCard(work));
  }
}

export function renderStatus(
  el: HTMLElement,
  message: string,
  isError = false,
): void {
  el.textContent = message;
  el.classList.toggle("is-error", isError);
}
