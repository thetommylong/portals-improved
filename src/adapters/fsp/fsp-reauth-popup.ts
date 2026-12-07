// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

const LOGIN_PENDING_KEY = "fsp.auth.login-pending.v1";

const RETRY_LABEL = /thử lại|try again|retry/i;

/** Cloudflare managed-challenge / Turnstile markers in the reauth popup. */
export function isCloudflareChallengeWindow(win: Window): boolean {
  try {
    const title = win.document.title || "";
    if (/just a moment|attention required|cloudflare/i.test(title)) {
      return true;
    }
    return !!win.document.querySelector?.(
      "#challenge-form, #cf-challenge-running, .cf-turnstile, [name=cf-turnstile-response]",
    );
  } catch {
    return false;
  }
}

/** FSP auth-status walls that only offer a manual retry button. */
export function isAuthStatusRetryWall(hash: string): boolean {
  if (!/#\/auth\/status/i.test(hash)) return false;
  return /reason=(interrupted|connection)/i.test(hash);
}

/**
 * Clear pending flag and click FSP's retry once so the reauth popup does not
 * sit on the status wall. Prefer click over navigation — replacing root in a
 * loop trips FSP's `reason=connection` "will not auto-redirect" page.
 * @returns true when we acted on a retry wall.
 */
export function dismissInterruptedAuthStatus(popup: Window): boolean {
  const hash = popup.location.hash || "";
  if (!isAuthStatusRetryWall(hash)) return false;

  try {
    popup.sessionStorage.removeItem(LOGIN_PENDING_KEY);
  } catch {
    // ignore
  }

  try {
    const buttons = popup.document.querySelectorAll("button");
    for (const btn of buttons) {
      const label = (btn.textContent || "").trim();
      if (RETRY_LABEL.test(label)) {
        btn.click();
        return true;
      }
    }
  } catch {
    // ignore
  }

  return false;
}
