// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();

vi.stubGlobal("GM_getValue", (key: string, def: unknown) =>
  store.has(key) ? store.get(key)! : def,
);
vi.stubGlobal("GM_setValue", (key: string, value: string) => {
  store.set(key, value);
});

function stubLocation(
  hostname: string,
  search = "",
  name = "",
  opener: Window | null = null,
  title = "",
  hash = "",
): void {
  const win: {
    name: string;
    opener: Window | null;
    location: { hostname: string; search: string; hash: string };
    document: { title: string; querySelector: () => null };
  } = {
    name,
    opener,
    location: { hostname, search, hash },
    document: { title, querySelector: () => null },
  };
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", win.document);
}

describe("gate", () => {
  beforeEach(() => {
    store.clear();
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.stubGlobal("GM_getValue", (key: string, def: unknown) =>
      store.has(key) ? store.get(key)! : def,
    );
    vi.stubGlobal("GM_setValue", (key: string, value: string) => {
      store.set(key, value);
    });
  });

  it("stays idle on non-portal hosts without mock", async () => {
    stubLocation("www.tiktok.com");
    const { shouldBoot, hasLiveAdapter, isMockForced } = await import("./gate");
    expect(hasLiveAdapter()).toBe(false);
    expect(isMockForced()).toBe(false);
    expect(shouldBoot()).toBe(false);
  });

  it("boots on live portal hosts", async () => {
    stubLocation("fsp.fpt.edu.vn");
    const { shouldBoot, hasLiveAdapter } = await import("./gate");
    expect(hasLiveAdapter()).toBe(true);
    expect(shouldBoot()).toBe(true);
  });

  it("boots anywhere when GM portal:adapter is mock", async () => {
    stubLocation("www.tiktok.com");
    store.set("portal:adapter", "mock");
    const { shouldBoot, isMockForced } = await import("./gate");
    expect(isMockForced()).toBe(true);
    expect(shouldBoot()).toBe(true);
  });

  it("ignores ?adapter=mock off live hosts", async () => {
    stubLocation("www.tiktok.com", "?adapter=mock");
    const { shouldBoot, isMockForced } = await import("./gate");
    expect(isMockForced()).toBe(false);
    expect(shouldBoot()).toBe(false);
  });

  it("honors ?adapter=mock on live hosts", async () => {
    stubLocation("fsp.fpt.edu.vn", "?adapter=mock");
    const { shouldBoot, isMockForced } = await import("./gate");
    expect(isMockForced()).toBe(true);
    expect(shouldBoot()).toBe(true);
  });

  it("stays idle in the named reauth popup while opener is alive", async () => {
    const opener = { closed: false } as Window;
    stubLocation("fsp.fpt.edu.vn", "", "fsp-reauth", opener);
    const { shouldBoot, isReauthPopup, REAUTH_POPUP_NAME } =
      await import("./gate");
    expect(REAUTH_POPUP_NAME).toBe("fsp-reauth");
    expect(isReauthPopup()).toBe(true);
    expect(shouldBoot()).toBe(false);
  });

  it("stays idle for named reauth even with opener gone and empty title", async () => {
    // CF/COOP strips opener before "Just a moment…" lands — must not boot.
    stubLocation("fsp.fpt.edu.vn", "", "fsp-reauth", null, "");
    const { shouldBoot, isReauthPopup } = await import("./gate");
    expect(isReauthPopup()).toBe(true);
    expect(shouldBoot()).toBe(false);
    expect(window.name).toBe("fsp-reauth");
  });

  it("stays idle on Cloudflare challenge even when opener is gone", async () => {
    stubLocation("fsp.fpt.edu.vn", "", "fsp-reauth", null, "Just a moment...");
    const { shouldBoot, isReauthPopup, isAuthInterstitial } =
      await import("./gate");
    expect(isAuthInterstitial()).toBe(true);
    expect(isReauthPopup()).toBe(true);
    expect(shouldBoot()).toBe(false);
    expect(window.name).toBe("fsp-reauth");
  });

  it("stays idle on FEID with reauth name when opener is gone", async () => {
    stubLocation("feid.fpt.edu.vn", "", "fsp-reauth", null);
    const { shouldBoot, isReauthPopup } = await import("./gate");
    expect(isReauthPopup()).toBe(true);
    expect(shouldBoot()).toBe(false);
  });

  it("stays idle on main-window Cloudflare interstitial without reauth name", async () => {
    stubLocation("fsp.fpt.edu.vn", "", "", null, "Just a moment...");
    const { shouldBoot, isAuthInterstitial, isReauthPopup } =
      await import("./gate");
    expect(isReauthPopup()).toBe(false);
    expect(isAuthInterstitial()).toBe(true);
    expect(shouldBoot()).toBe(false);
  });

  it("stays idle when the session marker is set and the name is gone", async () => {
    // Cross-site FEID return can clear window.name before Turnstile paints.
    stubLocation("fsp.fpt.edu.vn", "", "", null, "");
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => (key === "pi:reauth-popup" ? "1" : null),
    });
    const { shouldBoot, isReauthPopup, REAUTH_POPUP_KEY } =
      await import("./gate");
    expect(REAUTH_POPUP_KEY).toBe("pi:reauth-popup");
    expect(isReauthPopup()).toBe(true);
    expect(shouldBoot()).toBe(false);
  });
});
