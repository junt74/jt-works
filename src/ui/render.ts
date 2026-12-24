import type { Category, Work, WorksCatalog } from "../collectors/types";
import { ALL_CATEGORIES } from "../config/categories";

export type FilterValue = "All" | Category;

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

  const title = document.createElement("h2");
  title.className = "work-card__title";
  title.textContent = work.name;

  const category = document.createElement("p");
  category.className = "work-card__category";
  category.textContent = `${work.category} · ${work.owner}`;

  const description = document.createElement("p");
  description.className = "work-card__description";
  if (work.description.trim() === "") {
    description.classList.add("is-empty");
    description.textContent = "説明文なし";
  } else {
    description.textContent = work.description;
  }

  const updated = document.createElement("p");
  updated.className = "work-card__updated";
  updated.textContent = `更新: ${formatDateTime(work.updatedAt)}`;

  const actions = document.createElement("div");
  actions.className = "work-card__actions";

  const openWork = document.createElement("a");
  openWork.className = "button-link button-link--primary";
  openWork.href = work.url;
  openWork.target = "_blank";
  openWork.rel = "noopener noreferrer";
  openWork.textContent = "作品を開く";

  actions.append(openWork);

  // 非公開リポジトリはソースリンクを出さない（sourceUrl も公開 JSON に含めない）
  if (work.sourcePublic && work.sourceUrl) {
    const openSource = document.createElement("a");
    openSource.className = "button-link";
    openSource.href = work.sourceUrl;
    openSource.target = "_blank";
    openSource.rel = "noopener noreferrer";
    openSource.textContent = "ソースを開く";
    actions.append(openSource);
  }

  article.append(title, category, description, updated, actions);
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
