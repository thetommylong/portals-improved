// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

/** Header chrome actions that can pin / spill into ⋯. */
export const HEADER_ACTIONS = [
  "settings",
  "refresh",
  "notifications",
  "chat",
] as const;

export type HeaderActionId = (typeof HEADER_ACTIONS)[number];

/** Prefer settings/refresh/notifs visible; chat spills first when tight. */
export const DEFAULT_HEADER_PINS: readonly HeaderActionId[] = [
  "settings",
  "refresh",
  "notifications",
  "chat",
];

function isHeaderActionId(value: unknown): value is HeaderActionId {
  return (
    typeof value === "string" &&
    (HEADER_ACTIONS as readonly string[]).includes(value)
  );
}

/** Normalize stored order: known ids once, then any missing defaults appended. */
export function normalizeHeaderPins(raw: unknown): HeaderActionId[] {
  const seen = new Set<HeaderActionId>();
  const out: HeaderActionId[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!isHeaderActionId(item) || seen.has(item)) continue;
      seen.add(item);
      out.push(item);
    }
  }
  for (const id of DEFAULT_HEADER_PINS) {
    if (seen.has(id)) continue;
    out.push(id);
  }
  return out;
}

/**
 * How many leading actions fit in `budgetPx`. Leaves one slot for ⋯ when not
 * everything fits. `slotPx` ≈ icon + gap.
 */
export function fitHeaderActions(
  order: readonly HeaderActionId[],
  budgetPx: number,
  slotPx: number,
): { pinned: HeaderActionId[]; overflow: HeaderActionId[] } {
  const n = order.length;
  if (n === 0) return { pinned: [], overflow: [] };
  const slot = Math.max(1, slotPx);
  const budget = Math.max(0, budgetPx);
  if (n * slot <= budget) {
    return { pinned: [...order], overflow: [] };
  }
  const pinnedCount = Math.max(
    0,
    Math.min(n - 1, Math.floor((budget - slot) / slot)),
  );
  return {
    pinned: order.slice(0, pinnedCount),
    overflow: order.slice(pinnedCount),
  };
}
