// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  NAV_HISTORY_KEY,
  NAV_PATH_PREFIX,
  NAV_QUERY_KEY,
  documentTitleForPage,
  isPageId,
  navLabelKey,
  pageFromHistoryState,
  pageFromLocation,
  pushNavHistory,
  replaceNavHistory,
  urlForPage,
} from "./navHistory";

describe("navHistory", () => {
  let replaceState: ReturnType<typeof vi.fn>;
  let pushState: ReturnType<typeof vi.fn>;
  let state: unknown;
  let href: string;

  beforeEach(() => {
    state = null;
    href = "https://fsp.fpt.edu.vn/#/student/dashboard";
    replaceState = vi.fn((s: unknown, _t: string, u?: string) => {
      state = s;
      if (typeof u === "string") {
        href = new URL(u, "https://fsp.fpt.edu.vn").href;
      }
    });
    pushState = vi.fn((s: unknown, _t: string, u?: string) => {
      state = s;
      if (typeof u === "string") {
        href = new URL(u, "https://fsp.fpt.edu.vn").href;
      }
    });
    vi.stubGlobal("history", {
      get state() {
        return state;
      },
      replaceState,
      pushState,
    });
    vi.stubGlobal("location", {
      get href() {
        return href;
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("accepts known page ids only", () => {
    expect(isPageId("home")).toBe(true);
    expect(isPageId("marks")).toBe(true);
    expect(isPageId("nope")).toBe(false);
    expect(isPageId(1)).toBe(false);
  });

  it("builds a document title without reloading", () => {
    expect(documentTitleForPage("Marks", "Portals Improved")).toBe(
      "Marks · Portals Improved",
    );
    expect(navLabelKey("marks")).toBe("nav.marks");
  });

  it("reads piPage from history state", () => {
    expect(pageFromHistoryState(null)).toBeNull();
    expect(pageFromHistoryState({ [NAV_HISTORY_KEY]: "clubs" })).toBe("clubs");
    expect(pageFromHistoryState({ [NAV_HISTORY_KEY]: "nope" })).toBeNull();
  });

  it("uses bare /<page> without touching the hash", () => {
    expect(
      urlForPage("marks", "https://fsp.fpt.edu.vn/#/student/dashboard"),
    ).toBe("/marks#/student/dashboard");
    expect(urlForPage("home", "https://fsp.fpt.edu.vn/marks#/")).toBe("/#/");
    expect(pageFromLocation("https://fsp.fpt.edu.vn/events#/student/x")).toBe(
      "events",
    );
    expect(
      pageFromLocation(`https://fsp.fpt.edu.vn${NAV_PATH_PREFIX}/feedback#/`),
    ).toBe("feedback");
    expect(
      pageFromLocation(`https://fsp.fpt.edu.vn/?${NAV_QUERY_KEY}=clubs#/`),
    ).toBe("clubs");
    expect(pageFromLocation("https://fsp.fpt.edu.vn/unknown#/")).toBeNull();
  });

  it("push/replace update state and address bar", () => {
    state = { portal: true };
    replaceNavHistory("home");
    expect(replaceState).toHaveBeenCalledWith(
      { portal: true, [NAV_HISTORY_KEY]: "home" },
      "",
      "/#/student/dashboard",
    );
    pushNavHistory("feedback");
    expect(pushState).toHaveBeenCalledWith(
      { portal: true, [NAV_HISTORY_KEY]: "feedback" },
      "",
      "/feedback#/student/dashboard",
    );
    expect(pageFromHistoryState(state)).toBe("feedback");
  });
});
