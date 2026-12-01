// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import { describe, expect, it } from "vitest";
import { columnCount, packColumns } from "./masonry";

describe("columnCount", () => {
  it("keeps at least one column and fits 312px cards", () => {
    expect(columnCount(0)).toBe(1);
    expect(columnCount(312)).toBe(1);
    expect(columnCount(40 + 312 * 2 + 12)).toBe(2);
  });
});

describe("packColumns", () => {
  it("deals items across columns", () => {
    expect(packColumns(["a", "b", "c", "d"], 2)).toEqual([
      ["a", "c"],
      ["b", "d"],
    ]);
  });
});
