// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import { RELEASES_URL } from "./onboarding";

export const RELEASE_API_URL =
  "https://api.github.com/repos/thetommylong/portals-improved/releases/latest";

/** Re-check GitHub at most once per day. */
export const UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

const CACHE_KEY = "update:cache";
const TOAST_DISMISSED_KEY = "update:toast-dismissed";

export interface RemoteUpdate {
  /** Semver without leading `v`. */
  version: string;
  tag: string;
  url: string;
}

interface UpdateCache {
  checkedAt: number;
  version: string;
  tag: string;
  url: string;
}

interface GhLatestRelease {
  tag_name: string;
  html_url: string;
  assets?: { name: string; browser_download_url: string }[];
}

export type ReleaseFetcher = () => Promise<GhLatestRelease>;

function defaultFetchLatest(): Promise<GhLatestRelease> {
  return new Promise((resolve, reject) => {
    if (typeof GM_xmlhttpRequest !== "function") {
      reject(new Error("GM_xmlhttpRequest unavailable"));
      return;
    }
    GM_xmlhttpRequest({
      method: "GET",
      url: RELEASE_API_URL,
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      responseType: "json",
      timeout: 15_000,
      onload(res) {
        if (res.status >= 200 && res.status < 300 && res.response) {
          resolve(res.response as GhLatestRelease);
          return;
        }
        reject(new Error(`GitHub release check failed (${res.status})`));
      },
      onerror() {
        reject(new Error("GitHub release check network error"));
      },
      ontimeout() {
        reject(new Error("GitHub release check timed out"));
      },
    });
  });
}

export function normalizeVersion(raw: string): string {
  return raw.trim().replace(/^v/i, "");
}

/** Compare dotted semver-ish strings. Returns <0 / 0 / >0. */
export function compareVersions(a: string, b: string): number {
  const pa = normalizeVersion(a)
    .split(".")
    .map((p) => Number.parseInt(p, 10) || 0);
  const pb = normalizeVersion(b)
    .split(".")
    .map((p) => Number.parseInt(p, 10) || 0);
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

export function isNewerVersion(remote: string, local: string): boolean {
  return compareVersions(remote, local) > 0;
}

function readCache(): UpdateCache | null {
  const raw = GM_getValue(CACHE_KEY, null);
  if (!raw || typeof raw !== "object") return null;
  const c = raw as UpdateCache;
  if (
    typeof c.checkedAt !== "number" ||
    typeof c.version !== "string" ||
    typeof c.tag !== "string" ||
    typeof c.url !== "string"
  ) {
    return null;
  }
  return c;
}

function writeCache(cache: UpdateCache): void {
  GM_setValue(CACHE_KEY, cache);
}

export function pickReleaseUrl(release: GhLatestRelease): string {
  const asset = release.assets?.find((a) => a.name === "script.user.js");
  if (asset?.browser_download_url) return asset.browser_download_url;
  if (release.html_url) return release.html_url;
  return RELEASES_URL;
}

function cacheToUpdate(cache: UpdateCache): RemoteUpdate {
  return { version: cache.version, tag: cache.tag, url: cache.url };
}

/** Sync read of a still-newer cached remote (About tab). */
export function getCachedRemoteUpdate(
  localVersion: string = __BUILD__.version,
): RemoteUpdate | null {
  const cache = readCache();
  if (!cache) return null;
  if (!isNewerVersion(cache.version, localVersion)) return null;
  return cacheToUpdate(cache);
}

export function getToastDismissedVersion(): string {
  const raw = GM_getValue(TOAST_DISMISSED_KEY, "");
  return typeof raw === "string" ? raw : "";
}

export function dismissUpdateToast(version: string): void {
  GM_setValue(TOAST_DISMISSED_KEY, normalizeVersion(version));
}

export function shouldShowUpdateToast(update: RemoteUpdate): boolean {
  return getToastDismissedVersion() !== normalizeVersion(update.version);
}

export interface CheckForRemoteUpdateOptions {
  now?: number;
  localVersion?: string;
  force?: boolean;
  fetch?: ReleaseFetcher;
}

/**
 * Cached GitHub latest-release check. Failures return null (no toast spam).
 */
export async function checkForRemoteUpdate(
  opts: CheckForRemoteUpdateOptions = {},
): Promise<RemoteUpdate | null> {
  const now = opts.now ?? Date.now();
  const localVersion = opts.localVersion ?? __BUILD__.version;
  const cache = readCache();

  if (
    !opts.force &&
    cache &&
    now - cache.checkedAt < UPDATE_CHECK_INTERVAL_MS
  ) {
    return isNewerVersion(cache.version, localVersion)
      ? cacheToUpdate(cache)
      : null;
  }

  try {
    const release = await (opts.fetch ?? defaultFetchLatest)();
    const tag = release.tag_name;
    const version = normalizeVersion(tag);
    if (!version) return null;

    const next: UpdateCache = {
      checkedAt: now,
      version,
      tag,
      url: pickReleaseUrl(release),
    };
    writeCache(next);

    return isNewerVersion(version, localVersion) ? cacheToUpdate(next) : null;
  } catch {
    // Offline / rate limit / GM missing — keep stale cache if still newer.
    return getCachedRemoteUpdate(localVersion);
  }
}
