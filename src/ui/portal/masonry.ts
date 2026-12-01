// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

const CARD = 312;
const GAP = 12;
const PAD = 40;

/** How many 312px cards fit in a padded content width. */
export function columnCount(width: number): number {
  return Math.max(1, Math.floor((width - PAD + GAP) / CARD));
}

/** Deal items left-to-right across `count` columns. */
export function packColumns<T>(items: readonly T[], count: number): T[][] {
  const cols: T[][] = Array.from({ length: count }, () => []);
  items.forEach((item, i) => cols[i % count]!.push(item));
  return cols;
}
