// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function fakeJwt(payload: Record<string, unknown>): string {
  const body = btoa(JSON.stringify(payload))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `hdr.${body}.sig`;
}

function memoryStorage(entries: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(entries));
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe("FspLiveAdapter.reauthenticate", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("copies a fresh oidc blob from the popup into opener sessionStorage", async () => {
    const fresh = fakeJwt({ exp: 9_999_999_999, userId: "u1" });
    const popupStorage = memoryStorage({
      "fsp.oidc.v1.client": JSON.stringify({
        authnResult: { access_token: fresh },
      }),
    });
    const openerStorage = memoryStorage();

    const popup = {
      name: "fsp-reauth",
      closed: false,
      sessionStorage: popupStorage,
      location: { href: "about:blank", hash: "" },
      document: { title: "" },
      close: vi.fn(() => {
        popup.closed = true;
      }),
    };

    const open = vi.fn(() => popup);
    vi.stubGlobal("sessionStorage", openerStorage);
    vi.stubGlobal("localStorage", memoryStorage());
    vi.stubGlobal("window", {
      location: {
        protocol: "https:",
        hostname: "fsp.fpt.edu.vn",
      },
      open,
    });

    const { FspLiveAdapter } = await import("./fsp-live");
    const adapter = new FspLiveAdapter();
    const ok = await adapter.reauthenticate(2_000);
    expect(ok).toBe(true);
    expect(open).toHaveBeenCalledWith(
      "",
      "fsp-reauth",
      expect.stringContaining("popup=yes"),
    );
    expect(openerStorage.getItem("fsp.oidc.v1.client")).toContain(fresh);
    expect(popupStorage.getItem("pi:reauth-popup")).toBeNull();
    expect(popup.name).toBe("");
    expect(popup.close).toHaveBeenCalled();
  });

  it("marks the popup session before navigating off about:blank", async () => {
    const popupStorage = memoryStorage();
    const writes: string[] = [];
    const setItem = popupStorage.setItem.bind(popupStorage);
    popupStorage.setItem = (key, value) => {
      writes.push(`${key}=${value}`);
      setItem(key, value);
    };

    const popup = {
      name: "fsp-reauth",
      closed: false,
      sessionStorage: popupStorage,
      location: { href: "about:blank", hash: "" },
      document: { title: "" },
      close: vi.fn(() => {
        popup.closed = true;
      }),
    };

    vi.stubGlobal("sessionStorage", memoryStorage());
    vi.stubGlobal("localStorage", memoryStorage());
    vi.stubGlobal("window", {
      location: {
        protocol: "https:",
        hostname: "fsp.fpt.edu.vn",
      },
      open: vi.fn(() => popup),
    });

    const { FspLiveAdapter } = await import("./fsp-live");
    const adapter = new FspLiveAdapter();
    const pending = adapter.reauthenticate(400);
    expect(writes).toContain("pi:reauth-popup=1");
    expect(popup.location.href).toBe("https://fsp.fpt.edu.vn/");
    popup.closed = true;
    await expect(pending).resolves.toBe(false);
  });

  it("accepts a handoff after the popup handle looks closed", async () => {
    const fresh = fakeJwt({ exp: 9_999_999_999, userId: "u1" });
    const openerStorage = memoryStorage();
    const shared = memoryStorage();
    const popup = {
      name: "fsp-reauth",
      closed: true,
      sessionStorage: memoryStorage(),
      location: { href: "about:blank", hash: "" },
      document: { title: "" },
      close: vi.fn(),
    };

    vi.stubGlobal("sessionStorage", openerStorage);
    vi.stubGlobal("localStorage", shared);
    vi.stubGlobal("window", {
      location: { protocol: "https:", hostname: "fsp.fpt.edu.vn" },
      open: vi.fn(() => popup),
    });

    const { FspLiveAdapter } = await import("./fsp-live");
    const adapter = new FspLiveAdapter();
    const pending = adapter.reauthenticate(2_000);
    shared.setItem(
      "pi:reauth-handoff:fsp.oidc.v1.client",
      JSON.stringify({ authnResult: { access_token: fresh } }),
    );
    await expect(pending).resolves.toBe(true);
    expect(openerStorage.getItem("fsp.oidc.v1.client")).toContain(fresh);
    expect(shared.getItem("pi:reauth-ack")).toBe("1");
  });

  it("returns false when the popup is blocked", async () => {
    vi.stubGlobal("localStorage", memoryStorage());
    vi.stubGlobal("window", {
      location: { protocol: "https:", hostname: "fsp.fpt.edu.vn" },
      open: vi.fn(() => null),
    });
    const { FspLiveAdapter } = await import("./fsp-live");
    const adapter = new FspLiveAdapter();
    await expect(adapter.reauthenticate(500)).resolves.toBe(false);
  });
});

describe("FspLiveAdapter.waitForValidSession", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("boots immediately from an expired JWT userId", async () => {
    const expired = fakeJwt({ exp: 1, userId: "cached-user" });
    vi.stubGlobal("localStorage", memoryStorage({ access_token: expired }));
    vi.stubGlobal("sessionStorage", memoryStorage());
    vi.stubGlobal("document", {
      querySelector: () => null,
      cookie: "",
    });
    vi.stubGlobal("window", {
      location: { protocol: "https:", hostname: "fsp.fpt.edu.vn" },
    });

    const { FspLiveAdapter } = await import("./fsp-live");
    const adapter = new FspLiveAdapter();
    await expect(adapter.waitForValidSession(5_000)).resolves.toBe(
      "cached-user",
    );
  });

  it("coerces numeric JWT userId for boot", async () => {
    const expired = fakeJwt({ exp: 1, userId: 42 });
    vi.stubGlobal("localStorage", memoryStorage({ access_token: expired }));
    vi.stubGlobal("sessionStorage", memoryStorage());
    vi.stubGlobal("document", {
      querySelector: () => null,
      cookie: "",
    });
    vi.stubGlobal("window", {
      location: { protocol: "https:", hostname: "fsp.fpt.edu.vn" },
    });

    const { FspLiveAdapter } = await import("./fsp-live");
    const adapter = new FspLiveAdapter();
    await expect(adapter.waitForValidSession(5_000)).resolves.toBe("42");
  });

  it("boots from pi:cache student id when JWT is missing", async () => {
    vi.stubGlobal(
      "localStorage",
      memoryStorage({
        "pi:cache:cal:cached-uid:index": "{}",
        "pi:cache:standing:cached-uid": "{}",
      }),
    );
    vi.stubGlobal("sessionStorage", memoryStorage());
    vi.stubGlobal("document", {
      querySelector: () => null,
      cookie: "",
    });
    vi.stubGlobal("window", {
      location: { protocol: "https:", hostname: "fsp.fpt.edu.vn" },
    });

    const { FspLiveAdapter } = await import("./fsp-live");
    const adapter = new FspLiveAdapter();
    await expect(adapter.waitForValidSession(5_000)).resolves.toBe(
      "cached-uid",
    );
  });
});
