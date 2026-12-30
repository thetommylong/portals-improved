// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import { describe, expect, it } from "vitest";
import {
  consumeReauthHandoff,
  publishReauthHandoff,
} from "./fsp-reauth-handoff";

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

describe("reauth handoff", () => {
  it("moves a fresh popup blob through localStorage into the opener", () => {
    const fresh = fakeJwt({ exp: 9_999_999_999 });
    const popup = memoryStorage({
      "fsp.oidc.v1.client": JSON.stringify({
        authnResult: { access_token: fresh },
      }),
    });
    const shared = memoryStorage();
    const opener = memoryStorage();

    expect(publishReauthHandoff(popup, shared, 100)).toBe(true);
    expect(shared.getItem("pi:reauth-handoff:fsp.oidc.v1.client")).toContain(
      fresh,
    );
    expect(consumeReauthHandoff(shared, opener, 100)).toBe(true);
    expect(opener.getItem("fsp.oidc.v1.client")).toContain(fresh);
    expect(shared.getItem("pi:reauth-handoff:fsp.oidc.v1.client")).toBeNull();
    expect(shared.getItem("pi:reauth-ack")).toBe("1");
  });

  it("ignores an expired popup blob", () => {
    const popup = memoryStorage({
      "fsp.oidc.v1.client": JSON.stringify({
        authnResult: { access_token: fakeJwt({ exp: 1 }) },
      }),
    });
    const shared = memoryStorage();
    expect(publishReauthHandoff(popup, shared, 100)).toBe(false);
    expect(shared.length).toBe(0);
  });
});
