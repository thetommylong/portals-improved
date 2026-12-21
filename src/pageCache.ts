// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

/** Page-origin JSON cache (localStorage). Not for secrets — use GM / secrets.ts. */

const NS = "pi:cache:";

/** Kinds whose first key part after `kind` is the student/user id (not campus). */
const STUDENT_CACHE_KINDS = new Set([
  "cal",
  "marks",
  "events",
  "homeworks",
  "clubs",
  "standing",
  "feedback",
  "feedback2024",
]);

export function pageCacheKey(kind: string, ...parts: string[]): string {
  return `${NS}${[kind, ...parts].join(":")}`;
}

/**
 * Best-effort student id from existing `pi:cache:*` keys when no JWT is present
 * (interrupted login / cleared OIDC). Skips `terms` (campus-scoped).
 */
export function cachedStudentIdFromPageCache(
  storage: Storage = localStorage,
): string | null {
  const counts = new Map<string, number>();
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key?.startsWith(NS)) continue;
    const parts = key.slice(NS.length).split(":");
    const kind = parts[0];
    const studentId = parts[1];
    if (!kind || !studentId || !STUDENT_CACHE_KINDS.has(kind)) continue;
    counts.set(studentId, (counts.get(studentId) ?? 0) + 1);
  }
  let best: string | null = null;
  let bestN = 0;
  for (const [id, n] of counts) {
    if (n > bestN) {
      best = id;
      bestN = n;
    }
  }
  return best;
}

export function getJson<T>(key: string, fallback: T | null = null): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Fail soft on quota / private mode — next fetch refills. */
export function setJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* QuotaExceededError or SecurityError */
  }
}

export function removeJson(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

/** Drop the key when `savedAt` is older than `ttlMs`. Callers keep their own key layout. */
export function readFreshJson<T extends { savedAt: number }>(
  key: string,
  ttlMs: number,
): T | null {
  const raw = getJson<T>(key, null);
  if (!raw) return null;
  if (Date.now() - raw.savedAt > ttlMs) {
    removeJson(key);
    return null;
  }
  return raw;
}
