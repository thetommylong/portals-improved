// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  UPDATE_CHECK_INTERVAL_MS,
  checkForRemoteUpdate,
  compareVersions,
  dismissUpdateToast,
  getCachedRemoteUpdate,
  isNewerVersion,
  normalizeVersion,
  pickReleaseUrl,
  shouldShowUpdateToast,
} from "./updateCheck";

const store = new Map<string, unknown>();

describe("updateCheck", () => {
  beforeEach(() => {
    store.clear();
    vi.stubGlobal("GM_getValue", (key: string, def: unknown) =>
      store.has(key) ? store.get(key) : def,
    );
    vi.stubGlobal("GM_setValue", (key: string, val: unknown) => {
      store.set(key, val);
    });
  });

  it("normalizes and compares versions", () => {
    expect(normalizeVersion("v1.4.0")).toBe("1.4.0");
    expect(compareVersions("1.4.0", "1.3.9")).toBeGreaterThan(0);
    expect(compareVersions("1.4.0", "1.4.0")).toBe(0);
    expect(isNewerVersion("1.5.0", "1.4.0")).toBe(true);
    expect(isNewerVersion("1.4.0", "9.9.9")).toBe(false);
  });

  it("prefers script.user.js asset URL", () => {
    expect(
      pickReleaseUrl({
        tag_name: "v1.5.0",
        html_url: "https://github.com/x/y/releases/tag/v1.5.0",
        assets: [
          {
            name: "notes.md",
            browser_download_url: "https://example.com/notes",
          },
          {
            name: "script.user.js",
            browser_download_url: "https://example.com/script.user.js",
          },
        ],
      }),
    ).toBe("https://example.com/script.user.js");
  });

  it("caches remote release and reports when newer than local", async () => {
    const update = await checkForRemoteUpdate({
      now: 1_000,
      localVersion: "1.0.0",
      fetch: async () => ({
        tag_name: "v1.5.0",
        html_url: "https://github.com/x/y/releases/tag/v1.5.0",
        assets: [
          {
            name: "script.user.js",
            browser_download_url: "https://example.com/script.user.js",
          },
        ],
      }),
    });

    expect(update).toEqual({
      version: "1.5.0",
      tag: "v1.5.0",
      url: "https://example.com/script.user.js",
    });
    expect(getCachedRemoteUpdate("1.0.0")).toEqual(update);
    expect(shouldShowUpdateToast(update!)).toBe(true);

    dismissUpdateToast("1.5.0");
    expect(shouldShowUpdateToast(update!)).toBe(false);
  });

  it("returns null when remote is not newer", async () => {
    const update = await checkForRemoteUpdate({
      now: 1_000,
      localVersion: "9.9.9",
      fetch: async () => ({
        tag_name: "v1.4.0",
        html_url: "https://github.com/x/y/releases/tag/v1.4.0",
      }),
    });
    expect(update).toBeNull();
    expect(getCachedRemoteUpdate("9.9.9")).toBeNull();
  });

  it("reuses cache within the check interval", async () => {
    let calls = 0;
    const fetch = async () => {
      calls += 1;
      return {
        tag_name: "v2.0.0",
        html_url: "https://github.com/x/y/releases/tag/v2.0.0",
      };
    };

    await checkForRemoteUpdate({
      now: 1_000,
      localVersion: "1.0.0",
      fetch,
    });
    const second = await checkForRemoteUpdate({
      now: 1_000 + UPDATE_CHECK_INTERVAL_MS - 1,
      localVersion: "1.0.0",
      fetch,
    });

    expect(calls).toBe(1);
    expect(second?.version).toBe("2.0.0");
  });

  it("refetches after the interval and falls back to cache on error", async () => {
    await checkForRemoteUpdate({
      now: 1_000,
      localVersion: "1.0.0",
      fetch: async () => ({
        tag_name: "v2.0.0",
        html_url: "https://github.com/x/y/releases/tag/v2.0.0",
      }),
    });

    const failed = await checkForRemoteUpdate({
      now: 1_000 + UPDATE_CHECK_INTERVAL_MS + 1,
      localVersion: "1.0.0",
      fetch: async () => {
        throw new Error("offline");
      },
    });

    expect(failed?.version).toBe("2.0.0");
  });
});
