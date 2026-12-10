// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import { gmGetMigrate, gmSetMigrate } from "./gmPrefs";
import { normalizeHeaderPins, type HeaderActionId } from "./headerPins";

export {
  DEFAULT_HEADER_PINS,
  fitHeaderActions,
  HEADER_ACTIONS,
  normalizeHeaderPins,
  type HeaderActionId,
} from "./headerPins";

const PINS_KEY = "header-pins";

function storedPins(): HeaderActionId[] {
  return normalizeHeaderPins(gmGetMigrate(PINS_KEY, "fsp:header-pins", null));
}

class HeaderPinsStore {
  order = $state<HeaderActionId[]>(storedPins());

  setOrder(next: readonly HeaderActionId[]): void {
    const normalized = normalizeHeaderPins(next);
    this.order = normalized;
    gmSetMigrate(PINS_KEY, "fsp:header-pins", normalized);
  }

  move(id: HeaderActionId, delta: -1 | 1): void {
    const i = this.order.indexOf(id);
    if (i < 0) return;
    const j = i + delta;
    if (j < 0 || j >= this.order.length) return;
    const next = [...this.order];
    const [item] = next.splice(i, 1);
    next.splice(j, 0, item);
    this.setOrder(next);
  }
}

export const headerPins = new HeaderPinsStore();
