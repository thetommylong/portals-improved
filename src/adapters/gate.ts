// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import { matchesHost } from "../sdk/adapter";
import { LIVE_HOST_FRAGMENTS } from "./hosts";

const ADAPTER_KEY = "portal:adapter";

/**
 * `window.name` for the SSO popup opened by `FspLiveAdapter.reauthenticate`.
 * Browsers may clear the name on a cross-site hop to FEID, so the popup also
 * keeps `REAUTH_POPUP_KEY` in its own sessionStorage. Gate must stay idle so
 * the shell does not `replaceChildren` over the portal login page.
 * Opener clears both in `finish` before `close` so a leftover tab can boot.
 */
export const REAUTH_POPUP_NAME = "fsp-reauth";

/** Per-tab marker. Not localStorage: that store is shared with the main tab. */
export const REAUTH_POPUP_KEY = "pi:reauth-popup";

/** Lightweight host gate — safe to import from the userscript entry before
 *  loading the shell/adapters bundle. */
export function hasLiveAdapter(): boolean {
  return matchesHost(window.location.hostname, LIVE_HOST_FRAGMENTS);
}

/**
 * Cloudflare challenge / FEID / FSP auth routes. Opener is often stripped
 * (COOP) on these pages — still must not inject the shell mid-SSO.
 */
export function isAuthInterstitial(): boolean {
  try {
    const title = document.title || "";
    if (/just a moment|attention required|cloudflare/i.test(title)) {
      return true;
    }
    const host = window.location.hostname.toLowerCase();
    if (
      host.includes("cloudflare") ||
      host.startsWith("challenges.") ||
      host.includes("feid")
    ) {
      return true;
    }
    if (/#\/auth\//i.test(window.location.hash || "")) return true;
    // Managed challenge / Turnstile markers (title may still be empty at start).
    if (
      document.querySelector?.(
        "#challenge-form, #cf-challenge-running, .cf-turnstile, [name=cf-turnstile-response]",
      )
    ) {
      return true;
    }
  } catch {
    return true;
  }
  return false;
}

/**
 * True inside the live SSO popup (`window.open(..., REAUTH_POPUP_NAME)`).
 * Name or the session marker is enough: Cloudflare/COOP often nulls `opener`
 * before the challenge title exists, and a cross-site FEID hop can clear the
 * name before Turnstile paints. Parent clears both before close.
 */
export function isReauthPopup(): boolean {
  if (window.name === REAUTH_POPUP_NAME) return true;
  try {
    return sessionStorage.getItem(REAUTH_POPUP_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Mock override. GM storage always wins. The `?adapter=mock` query param is
 * honored only on a live-adapter host so arbitrary pages cannot force the
 * shell via a crafted URL (DESIGN.md / security remediation).
 */
export function isMockForced(): boolean {
  if (GM_getValue<string>(ADAPTER_KEY, "") === "mock") return true;
  if (new URLSearchParams(window.location.search).get("adapter") !== "mock") {
    return false;
  }
  return hasLiveAdapter();
}

/** Whether the shell (and deferred userscript CSS) should load on this page. */
export function shouldBoot(): boolean {
  if (isReauthPopup()) return false;
  if (isAuthInterstitial()) return false;
  return hasLiveAdapter() || isMockForced();
}

export { ADAPTER_KEY };
