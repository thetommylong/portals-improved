// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import { REAUTH_POPUP_KEY } from "../gate";
import { copyFreshOidcBlobs } from "./fsp-auth-token";

const HANDOFF_PREFIX = "pi:reauth-handoff:";
const ACK_KEY = "pi:reauth-ack";

function dropHandoffKeys(storage: Storage): void {
  const drop: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith(HANDOFF_PREFIX)) drop.push(key);
  }
  for (const key of drop) storage.removeItem(key);
}

function prefixedView(storage: Storage, prefix: string): Storage {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith(prefix)) keys.push(key.slice(prefix.length));
  }
  return {
    get length() {
      return keys.length;
    },
    key(index: number) {
      return keys[index] ?? null;
    },
    getItem(key: string) {
      return storage.getItem(prefix + key);
    },
    setItem(key: string, value: string) {
      storage.setItem(prefix + key, value);
    },
    removeItem(key: string) {
      storage.removeItem(prefix + key);
    },
    clear() {
      dropHandoffKeys(storage);
    },
  };
}

/** Clear a previous attempt so a new popup does not close on a stale ack. */
export function resetReauthHandoff(storage: Storage = localStorage): void {
  try {
    dropHandoffKeys(storage);
    storage.removeItem(ACK_KEY);
  } catch {
    // ignore
  }
}

/**
 * Popup → opener. Turnstile can send COOP, which makes the opener's popup
 * handle look closed while the window is still loading the portal.
 * localStorage is shared across those browsing contexts; sessionStorage is not.
 */
export function publishReauthHandoff(
  from: Storage = sessionStorage,
  to: Storage = localStorage,
  nowSec: number = Date.now() / 1000,
): boolean {
  return copyFreshOidcBlobs(from, prefixedView(to, HANDOFF_PREFIX), nowSec);
}

/** Move a published handoff into this tab's sessionStorage. */
export function consumeReauthHandoff(
  from: Storage = localStorage,
  to: Storage = sessionStorage,
  nowSec: number = Date.now() / 1000,
): boolean {
  if (!copyFreshOidcBlobs(prefixedView(from, HANDOFF_PREFIX), to, nowSec)) {
    return false;
  }
  dropHandoffKeys(from);
  from.setItem(ACK_KEY, "1");
  return true;
}

/** Idle popup: publish a fresh blob, then close once the opener acks. */
export function startReauthHandoff(): void {
  const tick = () => {
    try {
      if (localStorage.getItem(ACK_KEY) === "1") {
        sessionStorage.removeItem(REAUTH_POPUP_KEY);
        localStorage.removeItem(ACK_KEY);
        window.close();
        return;
      }
      publishReauthHandoff();
    } catch {
      // Challenge or cross-origin document — retry on the next load.
    }
    setTimeout(tick, 500);
  };
  tick();
}
