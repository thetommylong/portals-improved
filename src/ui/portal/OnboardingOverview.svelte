<script lang="ts">
  // SPDX-License-Identifier: AGPL-3.0-only
  // Copyright (C) 2026 thetommylong

  import { fly, scale } from "svelte/transition";
  import { cubicOut } from "svelte/easing";
  import { prefersReducedMotion } from "svelte/motion";
  import type { MessageKey } from "../../i18n.svelte";
  import { t } from "../../i18n.svelte";
  import { burstConfetti } from "../confetti";
  import { blockCancel, dismissIfSelf, modalDialog } from "./overlayFocus";
  import { scalePop } from "./popTransition";

  function featMotion(i: number) {
    if (prefersReducedMotion.current) return { duration: 0 };
    return { y: 8, duration: 220, delay: 40 + i * 35, easing: cubicOut };
  }

  const FEATURES: { name: MessageKey; hint: MessageKey }[] = [
    { name: "onboarding.featWeek", hint: "onboarding.featWeekHint" },
    { name: "onboarding.featWork", hint: "onboarding.featWorkHint" },
    { name: "onboarding.featMarks", hint: "onboarding.featMarksHint" },
    { name: "onboarding.featCampus", hint: "onboarding.featCampusHint" },
    { name: "onboarding.featLook", hint: "onboarding.featLookHint" },
    { name: "onboarding.featChat", hint: "onboarding.featChatHint" },
  ];

  let {
    open = false,
    onDismiss,
    onStartTour,
  }: {
    open?: boolean;
    onDismiss: () => void;
    onStartTour: () => void;
  } = $props();

  let layer: HTMLDialogElement | undefined = $state();
  let panel: HTMLDivElement | undefined = $state();
  let celebrated = false;

  $effect(() => {
    if (!open) {
      celebrated = false;
      return;
    }
    if (!panel || !layer || celebrated) return;
    celebrated = true;
    const r = panel.getBoundingClientRect();
    burstConfetti(
      r.left + r.width / 2,
      r.top + Math.min(72, r.height * 0.2),
      layer,
    );
  });
</script>

{#if open}
  <dialog
    class="ob-layer"
    aria-modal="true"
    aria-labelledby="ob-title"
    bind:this={layer}
    use:modalDialog
    onclick={dismissIfSelf(onDismiss)}
    oncancel={blockCancel(onDismiss)}
  >
    <div class="ob-panel" bind:this={panel} transition:scale={scalePop()}>
      <h2 id="ob-title" class="ob-title">{t("onboarding.ariaDialog")}</h2>
      <p class="ob-pitch">{t("onboarding.pitch")}</p>
      <ul class="ob-features">
        {#each FEATURES as feat, i (feat.name)}
          <li in:fly={featMotion(i)}>
            <span class="ob-feat-name">{t(feat.name)}:</span>
            {t(feat.hint)}
          </li>
        {/each}
      </ul>
      <p class="ob-disclaimer">{t("settings.disclaimer")}</p>
      <div class="ob-actions">
        <button type="button" class="ob-btn" onclick={onDismiss}>
          {t("onboarding.gotIt")}
        </button>
        <button type="button" class="ob-btn primary" onclick={onStartTour}>
          {t("onboarding.showAround")}
        </button>
      </div>
    </div>
  </dialog>
{/if}

<style>
  .ob-layer:modal {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    max-width: none;
    max-height: none;
    margin: 0;
    border: none;
    padding: 16px;
    background: transparent;
    color: var(--text);
    display: grid;
    place-items: center;
    overflow: visible;
  }

  .ob-layer::backdrop {
    background: color-mix(in srgb, var(--mantle) 55%, transparent);
  }

  .ob-panel {
    position: relative;
    z-index: 1;
    width: min(400px, 100%);
    max-height: 80vh;
    overflow-y: auto;
    background: var(--base);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-card);
    padding: 20px 18px 16px;
    box-shadow: 0 16px 48px rgba(0, 0, 0, 0.4);
  }

  .ob-title {
    margin: 0 0 8px;
    font-family: "Google Sans Flex", system-ui, sans-serif;
    font-size: var(--font-title);
    font-weight: 700;
    line-height: 1.25;
    color: var(--text);
  }

  .ob-pitch {
    margin: 0 0 12px;
    font-family: "Google Sans Flex", system-ui, sans-serif;
    font-size: var(--font-body);
    line-height: 1.45;
    color: var(--text-secondary);
  }

  .ob-features {
    margin: 0 0 12px;
    padding: 0 0 0 1.2em;
    font-family: "Google Sans Flex", system-ui, sans-serif;
    font-size: var(--font-body);
    line-height: 1.45;
    color: var(--text-secondary);
  }

  .ob-features li + li {
    margin-top: 6px;
  }

  .ob-feat-name {
    font-weight: 650;
    color: var(--text);
  }

  .ob-disclaimer {
    margin: 0 0 16px;
    font-family: "Google Sans Flex", system-ui, sans-serif;
    font-size: var(--font-label);
    line-height: 1.4;
    color: var(--text-secondary);
  }

  .ob-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .ob-btn {
    font-family: "Google Sans Flex", system-ui, sans-serif;
    font-size: var(--font-body);
    font-weight: 600;
    min-height: var(--hit-control, 32px);
    padding: 8px 14px;
    border-radius: var(--radius-control);
    border: 1px solid var(--border-strong);
    background: var(--surface-base);
    color: var(--text);
    cursor: pointer;
  }

  .ob-btn:hover {
    background: var(--surface1);
  }

  .ob-btn:focus-visible {
    outline: 2px solid var(--accent-strong);
    outline-offset: 1px;
  }

  .ob-btn.primary {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--base);
  }

  .ob-btn.primary:hover {
    filter: brightness(1.05);
  }
</style>
