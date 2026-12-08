// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface OverlayFocusHandle {
  /** Call from the dialog/panel's keydown (bubbling). */
  onKeydown(e: KeyboardEvent): void;
  /** Release focus restore. */
  release(): void;
}

/**
 * Focus trap + initial focus for modal overlays. Escape is handled by the
 * caller via `onEscape` (so window-level and local handlers stay consistent).
 */
export function attachOverlayFocus(
  container: HTMLElement,
  onEscape: () => void,
): OverlayFocusHandle {
  const previouslyFocused =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;

  const focusables = () =>
    Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (el) => !el.hasAttribute("disabled") && el.tabIndex !== -1,
    );

  const focusInitial = () => {
    const first = focusables()[0] ?? container;
    if (typeof first.focus === "function") {
      first.focus({ preventScroll: true });
    } else if (typeof container.focus === "function") {
      container.focus({ preventScroll: true });
    }
  };
  // Sync focus can lose to a closing <dialog> restore (e.g. overview → tour).
  focusInitial();
  requestAnimationFrame(() => {
    requestAnimationFrame(focusInitial);
  });
  const retry = window.setTimeout(focusInitial, 50);

  function onKeydown(e: KeyboardEvent): void {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onEscape();
      return;
    }
    if (e.key !== "Tab") return;
    const list = focusables();
    if (list.length === 0) {
      e.preventDefault();
      container.focus();
      return;
    }
    const firstEl = list[0];
    const lastEl = list[list.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && active === firstEl) {
      e.preventDefault();
      lastEl.focus();
    } else if (!e.shiftKey && active === lastEl) {
      e.preventDefault();
      firstEl.focus();
    }
  }

  container.addEventListener("keydown", onKeydown);

  return {
    onKeydown,
    release() {
      window.clearTimeout(retry);
      container.removeEventListener("keydown", onKeydown);
      previouslyFocused?.focus?.();
    },
  };
}

/** `<dialog>.showModal()` for centered modals. Anchored panels stay on the trap above. */
export function modalDialog(node: HTMLDialogElement) {
  node.showModal();
  return {
    destroy() {
      if (node.isConnected && node.open) node.close();
    },
  };
}

/** Backdrop clicks are retargeted onto the dialog; padding inside the box is not a dismiss. */
export function dismissBackdrop(close: () => void) {
  return (e: MouseEvent) => {
    const el = e.target instanceof Element ? e.target.closest("dialog") : null;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const inside =
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom;
    if (!inside) close();
  };
}

/**
 * Full-viewport dialog: empty padding is the dialog itself, the panel is a child.
 * Svelte 5 delegates clicks, so `currentTarget` is not the dialog.
 */
export function dismissIfSelf(close: () => void) {
  return (e: MouseEvent) => {
    if (e.target instanceof HTMLDialogElement) close();
  };
}

/** Keep the dialog open so the Svelte outro can run, then let the parent unmount it. */
export function blockCancel(close: () => void) {
  return (e: Event) => {
    e.preventDefault();
    close();
  };
}
