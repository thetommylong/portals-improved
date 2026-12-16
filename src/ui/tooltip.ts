// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import {
  autoUpdate,
  computePosition,
  flip,
  offset,
  shift,
} from "@floating-ui/dom";
import { pageDocument } from "../notifications";

const SHOW_DELAY_MS = 400;

/**
 * Floating UI tooltip action. `use:tooltip={"Label"}` — hover/focus.
 * Mounts under `#fsp-qol-root` when present so theme tokens apply.
 */
export function tooltip(node: HTMLElement, content: string) {
  let text = content.trim();
  let tipEl: HTMLDivElement | undefined;
  let stopAuto: (() => void) | undefined;
  let showTimer: number | undefined;

  function host(): HTMLElement {
    const doc = pageDocument();
    return doc.getElementById("fsp-qol-root") ?? doc.body;
  }

  function destroyTip() {
    stopAuto?.();
    stopAuto = undefined;
    tipEl?.remove();
    tipEl = undefined;
  }

  function place() {
    if (!tipEl) return;
    void computePosition(node, tipEl, {
      placement: "top",
      middleware: [offset(6), flip(), shift({ padding: 8 })],
    }).then(({ x, y }) => {
      if (!tipEl) return;
      tipEl.style.left = `${x}px`;
      tipEl.style.top = `${y}px`;
    });
  }

  function show() {
    if (!text || tipEl) return;
    const doc = pageDocument();
    tipEl = doc.createElement("div");
    tipEl.className = "fsp-tooltip";
    tipEl.setAttribute("role", "tooltip");
    tipEl.textContent = text;
    host().append(tipEl);
    stopAuto = autoUpdate(node, tipEl, place);
    place();
  }

  function onEnter() {
    window.clearTimeout(showTimer);
    showTimer = window.setTimeout(show, SHOW_DELAY_MS);
  }

  function onLeave() {
    window.clearTimeout(showTimer);
    destroyTip();
  }

  node.addEventListener("pointerenter", onEnter);
  node.addEventListener("pointerleave", onLeave);
  node.addEventListener("focus", onEnter);
  node.addEventListener("blur", onLeave);

  return {
    update(next: string) {
      text = next.trim();
      if (tipEl) tipEl.textContent = text;
      if (!text) destroyTip();
    },
    destroy() {
      window.clearTimeout(showTimer);
      destroyTip();
      node.removeEventListener("pointerenter", onEnter);
      node.removeEventListener("pointerleave", onLeave);
      node.removeEventListener("focus", onEnter);
      node.removeEventListener("blur", onLeave);
    },
  };
}
