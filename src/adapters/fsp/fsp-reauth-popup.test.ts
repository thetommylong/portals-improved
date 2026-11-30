// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import { describe, expect, it, vi } from "vitest";
import {
  dismissInterruptedAuthStatus,
  isAuthStatusRetryWall,
} from "./fsp-reauth-popup";

describe("isAuthStatusRetryWall", () => {
  it("matches interrupted and connection status hashes", () => {
    expect(isAuthStatusRetryWall("#/auth/status?reason=interrupted")).toBe(
      true,
    );
    expect(isAuthStatusRetryWall("#/auth/status?reason=connection")).toBe(true);
    expect(isAuthStatusRetryWall("#/student/dashboard/main")).toBe(false);
    expect(isAuthStatusRetryWall("#/auth/status")).toBe(false);
  });
});

describe("dismissInterruptedAuthStatus", () => {
  it("clicks retry and clears login-pending on interrupted", () => {
    const removeItem = vi.fn();
    const click = vi.fn();
    const popup = {
      location: { hash: "#/auth/status?reason=interrupted" },
      sessionStorage: { removeItem },
      document: {
        querySelectorAll: () => [{ textContent: "  Thử lại  ", click }],
      },
    } as unknown as Window;

    expect(dismissInterruptedAuthStatus(popup)).toBe(true);
    expect(removeItem).toHaveBeenCalledWith("fsp.auth.login-pending.v1");
    expect(click).toHaveBeenCalled();
  });

  it("clicks retry on connection wall without navigating", () => {
    const click = vi.fn();
    const popup = {
      location: {
        hash: "#/auth/status?reason=connection",
        replace: vi.fn(),
      },
      sessionStorage: { removeItem: vi.fn() },
      document: {
        querySelectorAll: () => [{ textContent: "Thử lại", click }],
      },
    } as unknown as Window;

    expect(dismissInterruptedAuthStatus(popup)).toBe(true);
    expect(click).toHaveBeenCalled();
    expect(popup.location.replace).not.toHaveBeenCalled();
  });

  it("returns false when no retry button exists", () => {
    const popup = {
      location: { hash: "#/auth/status?reason=interrupted" },
      sessionStorage: { removeItem: vi.fn() },
      document: { querySelectorAll: () => [] },
    } as unknown as Window;

    expect(dismissInterruptedAuthStatus(popup)).toBe(false);
  });

  it("no-ops off the status wall", () => {
    const popup = {
      location: { hash: "#/auth/login" },
      sessionStorage: { removeItem: vi.fn() },
      document: { querySelectorAll: () => [] },
    } as unknown as Window;

    expect(dismissInterruptedAuthStatus(popup)).toBe(false);
  });
});
