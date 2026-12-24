import type { WorksCatalog } from "../collectors/types";
import { isValidCatalog, normalizeCatalog } from "../collectors/catalog";
import {
  filterWorks,
  renderFilters,
  renderMeta,
  renderStatus,
  renderWorks,
  type FilterValue,
} from "./render";

function requireElement<T extends HTMLElement>(selector: string): T {
  const el = document.querySelector<T>(selector);
  if (!el) {
    throw new Error(`Required DOM node missing: ${selector}`);
  }
  return el;
}

const metaEl = requireElement<HTMLElement>("#site-meta");
const filtersEl = requireElement<HTMLElement>("#category-filters");
const statusEl = requireElement<HTMLElement>("#status");
const gridEl = requireElement<HTMLElement>("#work-grid");

let catalog: WorksCatalog | null = null;
let activeFilter: FilterValue = "All";

function refresh(): void {
  if (!catalog) return;

  const visible = filterWorks(catalog.works, activeFilter);
  renderMeta(metaEl, catalog, visible.length);
  renderFilters(filtersEl, activeFilter, (next) => {
    activeFilter = next;
    refresh();
  });
  renderWorks(gridEl, visible);

  if (catalog.works.length === 0) {
    renderStatus(statusEl, "掲載できる作品がまだありません。");
  } else if (visible.length === 0) {
    renderStatus(statusEl, "このカテゴリに該当する作品はありません。");
  } else {
    renderStatus(statusEl, "");
  }
}

async function loadCatalog(): Promise<void> {
  renderStatus(statusEl, "作品情報を読み込み中…");

  // Vite の base（/jt-works/）を考慮した公開ルート基準パス
  const catalogUrl = `${import.meta.env.BASE_URL}data/works.json`;

  try {
    const res = await fetch(catalogUrl, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data: unknown = await res.json();
    if (!isValidCatalog(data)) {
      throw new Error("Invalid catalog shape");
    }
    catalog = normalizeCatalog(data);
    refresh();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("Failed to load catalog", message, catalogUrl);
    catalog = null;
    metaEl.textContent = "";
    filtersEl.replaceChildren();
    gridEl.replaceChildren();
    renderStatus(
      statusEl,
      "作品情報の読み込みに失敗しました。時間をおいて再度お試しください。",
      true,
    );
  }
}

void loadCatalog();
