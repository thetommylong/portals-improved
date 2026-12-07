// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import { ALL_NAV_ITEMS, type PageId } from "./navCatalog";

/** History.state key so portal SPA state and ours can coexist. */
export const NAV_HISTORY_KEY = "piPage";

/** Legacy path prefix (`/pi/marks`) — still read, rewritten to bare `/marks`. */
export const NAV_PATH_PREFIX = "/pi";

/** Legacy query key — still read, then rewritten to a path segment. */
export const NAV_QUERY_KEY = "pi";

const PAGE_IDS = new Set<string>(ALL_NAV_ITEMS.map((i) => i.id));

export function isPageId(value: unknown): value is PageId {
  return typeof value === "string" && PAGE_IDS.has(value);
}

/** Browser title for a shell page — no reload, just `document.title`. */
export function documentTitleForPage(
  pageLabel: string,
  appName: string,
): string {
  return `${pageLabel} · ${appName}`;
}

export function navLabelKey(
  page: PageId,
): (typeof ALL_NAV_ITEMS)[number]["label"] {
  return ALL_NAV_ITEMS.find((i) => i.id === page)?.label ?? "nav.home";
}

export function pageFromHistoryState(state: unknown): PageId | null {
  if (!state || typeof state !== "object") return null;
  const page = (state as Record<string, unknown>)[NAV_HISTORY_KEY];
  return isPageId(page) ? page : null;
}

export function pageFromLocation(href: string = location.href): PageId | null {
  try {
    const url = new URL(href);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    const bare = /^\/([^/]+)$/.exec(path);
    if (bare && isPageId(bare[1])) return bare[1];

    const prefixed = new RegExp(`^${NAV_PATH_PREFIX}/([^/]+)$`).exec(path);
    if (prefixed && isPageId(prefixed[1])) return prefixed[1];

    const legacy = url.searchParams.get(NAV_QUERY_KEY);
    return isPageId(legacy) ? legacy : null;
  } catch {
    return null;
  }
}

/** Bare `/marks` (home → `/`); keeps search/hash; drops legacy `?pi=` / `/pi/`. */
export function urlForPage(page: PageId, href: string = location.href): string {
  const url = new URL(href);
  url.searchParams.delete(NAV_QUERY_KEY);
  url.pathname = page === "home" ? "/" : `/${page}`;
  return `${url.pathname}${url.search}${url.hash}`;
}

function mergeNavState(page: PageId): object {
  const prev =
    history.state && typeof history.state === "object"
      ? (history.state as Record<string, unknown>)
      : {};
  return { ...prev, [NAV_HISTORY_KEY]: page };
}

/** Seed / sync without adding a stack entry (boot, same-page). */
export function replaceNavHistory(page: PageId): void {
  history.replaceState(mergeNavState(page), "", urlForPage(page));
}

/** Record a shell view change for the browser back/forward buttons. */
export function pushNavHistory(page: PageId): void {
  history.pushState(mergeNavState(page), "", urlForPage(page));
}
