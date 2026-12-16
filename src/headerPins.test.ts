// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import { describe, expect, it } from "vitest";
import {
  DEFAULT_HEADER_PINS,
  fitHeaderActions,
  normalizeHeaderPins,
} from "./headerPins";

describe("headerPins", () => {
  it("normalizeHeaderPins drops junk and appends missing defaults", () => {
    expect(normalizeHeaderPins(["chat", "nope", "chat", "settings"])).toEqual([
      "chat",
      "settings",
      "refresh",
      "notifications",
    ]);
    expect(normalizeHeaderPins(null)).toEqual([...DEFAULT_HEADER_PINS]);
  });

  it("fitHeaderActions keeps all when budget covers every slot", () => {
    const order = [...DEFAULT_HEADER_PINS];
    expect(fitHeaderActions(order, 4 * 44, 44)).toEqual({
      pinned: order,
      overflow: [],
    });
  });

  it("fitHeaderActions reserves one slot for overflow when tight", () => {
    const order = [...DEFAULT_HEADER_PINS];
    expect(fitHeaderActions(order, 3 * 44, 44)).toEqual({
      pinned: ["settings", "refresh"],
      overflow: ["notifications", "chat"],
    });
  });

  it("fitHeaderActions spills everything when only overflow fits", () => {
    expect(fitHeaderActions(DEFAULT_HEADER_PINS, 40, 44)).toEqual({
      pinned: [],
      overflow: [...DEFAULT_HEADER_PINS],
    });
  });
});
