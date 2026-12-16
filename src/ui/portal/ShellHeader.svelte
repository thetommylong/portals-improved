<script lang="ts">
  // SPDX-License-Identifier: AGPL-3.0-only
  // Copyright (C) 2026 thetommylong

  import type { Snippet } from "svelte";
  import { scale } from "svelte/transition";
  import {
    fitHeaderActions,
    headerPins,
    type HeaderActionId,
  } from "../../headerPins.svelte";
  import { t } from "../../i18n.svelte";
  import Icon from "../Icon.svelte";
  import { attachOverlayFocus, type OverlayFocusHandle } from "./overlayFocus";
  import { scalePop } from "./popTransition";
  import ScheduleDatePicker from "./ScheduleDatePicker.svelte";

  let {
    activeNav,
    scheduleDate,
    scheduleLabel,
    scheduleWeekMode,
    chatOpen,
    settingsOpen,
    unreadCount,
    contentRefreshing,
    showChat,
    showNotifications,
    settingsBtn = $bindable<HTMLButtonElement | undefined>(),
    overflowBtn = $bindable<HTMLButtonElement | undefined>(),
    settingsPanel,
    onToggleSidebar,
    onGoToday,
    onDateChange,
    onToggleChat,
    onToggleSettings,
    onOpenSettings,
    onCloseSettings,
    onRefresh,
    onNotifications,
    onPrepareOverflowOpen,
  }: {
    activeNav: string;
    scheduleDate: string;
    scheduleLabel: string;
    scheduleWeekMode: boolean;
    chatOpen: boolean;
    settingsOpen: boolean;
    unreadCount: number;
    contentRefreshing: boolean;
    showChat: boolean;
    showNotifications: boolean;
    settingsBtn?: HTMLButtonElement;
    overflowBtn?: HTMLButtonElement;
    settingsPanel?: Snippet;
    onToggleSidebar: () => void;
    onGoToday: () => void;
    onDateChange: (iso: string) => void;
    onToggleChat: () => void;
    onToggleSettings: () => void;
    onOpenSettings: () => void;
    onCloseSettings: () => void;
    onRefresh: () => void;
    onNotifications: () => void;
    onPrepareOverflowOpen: () => void;
  } = $props();

  let overflowOpen = $state(false);
  let overflowPop: HTMLDivElement | undefined = $state();
  let refreshBtn: HTMLButtonElement | undefined = $state();
  let datePickerOpen = $state(false);
  let datePickerBtn = $state<HTMLButtonElement>();
  let headerEl: HTMLElement | undefined = $state();
  let headerRightEl: HTMLElement | undefined = $state();
  let fitPinned = $state<HeaderActionId[]>([]);
  let fitOverflow = $state<HeaderActionId[]>([]);
  /** Keep header chrome still while Settings is open so the pop does not jump. */
  let frozenLayoutOrder = $state<HeaderActionId[] | null>(null);

  const available = $derived(
    headerPins.order.filter((id) => {
      if (id === "chat") return showChat;
      if (id === "notifications") return showNotifications;
      return true;
    }),
  );
  const settingsPinned = $derived(fitPinned.includes("settings"));
  const chatPinned = $derived(fitPinned.includes("chat"));
  const refreshOverflowed = $derived(fitOverflow.includes("refresh"));
  const notifOverflowed = $derived(fitOverflow.includes("notifications"));
  const settingsOverflowed = $derived(fitOverflow.includes("settings"));
  const chatOverflowed = $derived(fitOverflow.includes("chat"));
  const showOverflow = $derived(fitOverflow.length > 0);

  function closeDatePicker() {
    datePickerOpen = false;
  }

  function toggleDatePicker() {
    datePickerOpen = !datePickerOpen;
    if (datePickerOpen) {
      onCloseSettings();
      closeOverflow();
    }
  }

  function closeOverflow() {
    if (!overflowOpen) return;
    overflowOpen = false;
  }

  function toggleOverflow() {
    if (overflowOpen) {
      closeOverflow();
      return;
    }
    onPrepareOverflowOpen();
    onCloseSettings();
    overflowOpen = true;
  }

  $effect(() => {
    if (!overflowOpen || !overflowPop) return;
    const handle: OverlayFocusHandle = attachOverlayFocus(
      overflowPop,
      closeOverflow,
    );
    function onPointerdown(e: Event) {
      if (!(e.target instanceof Node)) return;
      if (overflowPop?.contains(e.target)) return;
      if (overflowBtn?.contains(e.target)) return;
      closeOverflow();
    }
    document.addEventListener("pointerdown", onPointerdown);
    return () => {
      document.removeEventListener("pointerdown", onPointerdown);
      handle.release();
    };
  });

  $effect(() => {
    if (!showOverflow) closeOverflow();
  });

  $effect(() => {
    if (activeNav !== "home" || settingsOpen || overflowOpen) {
      datePickerOpen = false;
    }
  });

  $effect(() => {
    if (!settingsOpen) {
      frozenLayoutOrder = null;
      return;
    }
    if (frozenLayoutOrder !== null) return;
    frozenLayoutOrder = [...available];
  });

  $effect(() => {
    const order = frozenLayoutOrder ?? available;
    const header = headerEl;
    const right = headerRightEl;
    if (!header || !right) return;
    const measure = () => {
      const cs = getComputedStyle(header);
      const hit = Number.parseFloat(cs.getPropertyValue("--hit-icon")) || 40;
      const gap = 10;
      const slot = hit + gap;
      // header-right is flex:1 — its clientWidth is the stable pin budget
      // (left used to be flex:1, so header−left was ~0 and everything spilled).
      const budget = Math.max(0, right.clientWidth);
      const next = fitHeaderActions(order, budget, slot);
      fitPinned = next.pinned;
      fitOverflow = next.overflow;
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(header);
    ro.observe(right);
    return () => ro.disconnect();
  });

  /**
   * Header refresh / more_vert spin: keep the silly infinite spin, then ease
   * out to a small overshoot and ease out back to upright. Overshoot is not
   * tied to load progress.
   */
  let spinPhase = $state<"idle" | "spin">("idle");
  const SETTLE_OUT_MS = 165;
  const SETTLE_BACK_MS = 140;
  const OVERSHOOT_DEG = 14;

  function iconRotationDeg(el: Element): number {
    const cs = getComputedStyle(el);
    // Prefer individual `rotate` — Gecko often leaves transform as none while
    // a `rotate` keyframe animation is running (matrix read → 0 → snap).
    const rot = cs.rotate;
    if (rot && rot !== "none") {
      const n = Number.parseFloat(rot);
      if (Number.isFinite(n)) {
        let deg = n;
        while (deg > 180) deg -= 360;
        while (deg < -180) deg += 360;
        return deg;
      }
    }
    const t = cs.transform;
    if (!t || t === "none") return 0;
    const m = new DOMMatrixReadOnly(t);
    let deg = (Math.atan2(m.b, m.a) * 180) / Math.PI;
    while (deg > 180) deg -= 360;
    while (deg < -180) deg += 360;
    return deg;
  }

  function spinningIconHosts(): HTMLElement[] {
    const hosts: HTMLElement[] = [];
    if (refreshBtn) hosts.push(refreshBtn);
    else if (refreshOverflowed && overflowBtn) hosts.push(overflowBtn);
    const menuRefresh = overflowPop?.querySelector<HTMLElement>(
      ".overflow-item.spinning",
    );
    if (menuRefresh) hosts.push(menuRefresh);
    return hosts;
  }

  function springIconsHome(): void {
    const hosts = spinningIconHosts();
    const jobs = hosts.map((host) => {
      const icon = host.querySelector<HTMLElement>(".fsp-icon");
      return { icon, deg: icon ? iconRotationDeg(icon) : 0 };
    });
    if (jobs.every((j) => !j.icon)) {
      spinPhase = "idle";
      return;
    }

    // Freeze CSS spin on the live nodes, then two ease-out hops (to overshoot,
    // then home). Hold element refs so class churn can't remount mid-flight.
    for (const { icon, deg } of jobs) {
      if (!icon) continue;
      icon.getAnimations().forEach((a) => a.cancel());
      icon.style.animation = "none";
      icon.style.rotate = `${deg}deg`;
    }
    spinPhase = "idle";

    for (const { icon, deg } of jobs) {
      if (!icon) continue;
      // Ease past upright to the far side, then ease back to 0.
      const overshoot = deg >= 0 ? -OVERSHOOT_DEG : OVERSHOOT_DEG;
      void (async () => {
        try {
          const out = icon.animate(
            [{ rotate: `${deg}deg` }, { rotate: `${overshoot}deg` }],
            {
              duration: SETTLE_OUT_MS,
              easing: "ease-out",
              fill: "forwards",
            },
          );
          await out.finished;
          out.commitStyles();
          out.cancel();

          const back = icon.animate(
            [{ rotate: `${overshoot}deg` }, { rotate: "0deg" }],
            {
              duration: SETTLE_BACK_MS,
              easing: "ease-out",
              fill: "forwards",
            },
          );
          await back.finished;
          back.commitStyles();
          back.cancel();
        } catch {
          // Animation canceled (new refresh) — leave cleanup to the next run.
        } finally {
          icon.style.animation = "";
          icon.style.rotate = "";
        }
      })();
    }
  }

  $effect(() => {
    if (contentRefreshing) {
      spinPhase = "spin";
      return;
    }
    if (spinPhase !== "spin") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      spinPhase = "idle";
      return;
    }
    springIconsHome();
  });
</script>

<header class="header" bind:this={headerEl}>
  <div class="header-left">
    <button
      class="icon-btn"
      aria-label={t("aria.toggleMenu")}
      onclick={onToggleSidebar}
    >
      <Icon name="menu" size={22} />
    </button>
    <div class="header-nav">
      {#if activeNav === "home"}
        <button class="toolbar-btn" onclick={onGoToday}>
          {t("header.today")}
        </button>
        <div class="schedule-date-wrap">
          <button
            type="button"
            class="toolbar-btn schedule-date-btn"
            bind:this={datePickerBtn}
            aria-label={t("header.aria.pickDate")}
            aria-expanded={datePickerOpen}
            aria-haspopup="dialog"
            onclick={toggleDatePicker}
          >
            <span class="schedule-date-label">
              {scheduleLabel || scheduleDate}
            </span>
            <Icon name="event" size={18} />
          </button>
          <ScheduleDatePicker
            open={datePickerOpen}
            valueIso={scheduleDate}
            weekMode={scheduleWeekMode}
            trigger={datePickerBtn}
            onclose={closeDatePicker}
            onpick={onDateChange}
          />
        </div>
      {/if}
    </div>
  </div>
  <div class="header-right" data-onboarding="header" bind:this={headerRightEl}>
    {#each fitPinned as id (id)}
      {#if id === "chat"}
        <button
          class="icon-btn"
          class:active={chatOpen}
          data-onboarding="chat"
          aria-label={t("aria.toggleAssistant")}
          aria-expanded={chatOpen}
          onclick={onToggleChat}
        >
          <Icon name="chat" size={22} />
        </button>
      {:else if id === "settings"}
        <div class="settings-wrap">
          <button
            class="icon-btn"
            class:active={settingsOpen}
            bind:this={settingsBtn}
            aria-label={t("aria.appearance")}
            aria-expanded={settingsOpen}
            onclick={onToggleSettings}
          >
            <Icon name="settings" size={22} />
          </button>
          {@render settingsPanel?.()}
        </div>
      {:else if id === "refresh"}
        <button
          class="icon-btn"
          class:spinning={spinPhase === "spin"}
          bind:this={refreshBtn}
          aria-label={t("aria.refresh")}
          aria-busy={contentRefreshing}
          onclick={onRefresh}
        >
          <Icon name="refresh" size={22} />
        </button>
      {:else if id === "notifications"}
        <button
          class="icon-btn"
          class:has-badge={unreadCount > 0}
          aria-label={unreadCount > 0
            ? t("aria.notificationsUnread", { n: unreadCount })
            : t("aria.notificationsNone")}
          onclick={onNotifications}
        >
          <Icon
            name={unreadCount > 0 ? "notifications_active" : "notifications"}
            size={22}
          />
          {#if unreadCount > 0}
            <span class="badge">{unreadCount > 99 ? "99+" : unreadCount}</span>
          {/if}
        </button>
      {/if}
    {/each}

    {#if showOverflow}
      <div class="overflow-wrap">
        <button
          class="icon-btn"
          class:active={overflowOpen ||
            (chatOverflowed && chatOpen) ||
            (settingsOverflowed && settingsOpen)}
          class:has-badge={notifOverflowed && unreadCount > 0}
          class:spinning={refreshOverflowed && spinPhase === "spin"}
          bind:this={overflowBtn}
          data-onboarding={!chatPinned && showChat ? "chat" : undefined}
          aria-label={t("aria.moreActions")}
          aria-expanded={overflowOpen}
          aria-haspopup="menu"
          onclick={toggleOverflow}
        >
          <Icon name="more_vert" size={22} />
          {#if notifOverflowed && unreadCount > 0}
            <span class="badge">{unreadCount > 99 ? "99+" : unreadCount}</span>
          {/if}
        </button>
        {#if overflowOpen}
          <div
            class="overflow-pop"
            bind:this={overflowPop}
            role="menu"
            aria-label={t("aria.moreActions")}
            tabindex="-1"
            transition:scale={scalePop(0.9)}
          >
            {#each fitOverflow as id (id)}
              {#if id === "chat"}
                <button
                  class="overflow-item"
                  class:active={chatOpen}
                  role="menuitem"
                  data-onboarding="chat"
                  onclick={() => {
                    closeOverflow();
                    onToggleChat();
                  }}
                >
                  <Icon name="chat" size={20} />
                  <span>{t("header.actionAssistant")}</span>
                </button>
              {:else if id === "settings"}
                <button
                  class="overflow-item"
                  class:active={settingsOpen}
                  role="menuitem"
                  onclick={() => {
                    closeOverflow();
                    onOpenSettings();
                  }}
                >
                  <Icon name="settings" size={20} />
                  <span>{t("header.actionAppearance")}</span>
                </button>
              {:else if id === "refresh"}
                <button
                  class="overflow-item"
                  class:spinning={spinPhase === "spin"}
                  role="menuitem"
                  aria-busy={contentRefreshing}
                  onclick={() => {
                    closeOverflow();
                    onRefresh();
                  }}
                >
                  <Icon name="refresh" size={20} />
                  <span>{t("header.actionRefresh")}</span>
                </button>
              {:else if id === "notifications"}
                <button
                  class="overflow-item"
                  class:has-badge={unreadCount > 0}
                  role="menuitem"
                  onclick={() => {
                    closeOverflow();
                    onNotifications();
                  }}
                >
                  <Icon
                    name={unreadCount > 0
                      ? "notifications_active"
                      : "notifications"}
                    size={20}
                  />
                  <span>{t("header.actionNotifications")}</span>
                  {#if unreadCount > 0}
                    <span class="overflow-count"
                      >{unreadCount > 99 ? "99+" : unreadCount}</span
                    >
                  {/if}
                </button>
              {/if}
            {/each}
          </div>
        {/if}
        {#if !settingsPinned}
          <div class="settings-wrap settings-wrap-anchor">
            {@render settingsPanel?.()}
          </div>
        {/if}
      </div>
    {:else if !settingsPinned}
      <div class="settings-wrap settings-wrap-anchor">
        {@render settingsPanel?.()}
      </div>
    {/if}
  </div>
</header>

<style>
  .header {
    display: flex;
    align-items: center;
    gap: 10px;
    background: var(--surface-raised);
    border: none;
    border-bottom: 1px solid var(--border-subtle);
    border-radius: 0;
    padding: 10px 20px;
    flex-shrink: 0;
    height: auto;
    line-height: normal;
  }

  .header-left {
    display: flex;
    align-items: center;
    flex: 0 1 auto;
    min-width: 0;
  }

  .header-right {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 10px;
    flex: 1 1 auto;
    min-width: 0;
  }

  .icon-btn {
    display: inline-grid;
    place-items: center;
    /* Sized via --hit-* from pointer mode (media + last pointerType). */
    min-width: var(--hit-icon);
    min-height: var(--hit-icon);
    width: var(--hit-icon);
    height: var(--hit-icon);
    border: none;
    border-radius: 8px;
    background: transparent;
    cursor: pointer;
    color: var(--text);
    transition: transform 0.15s ease;
    position: relative;
  }

  .icon-btn > :global(.fsp-icon) {
    display: block;
    /* Material-derived paths sit slightly low in the 24 box; nudge optically. */
    translate: 0 -0.5px;
  }

  .icon-btn.spinning > :global(.fsp-icon) {
    animation: refresh-spin 0.85s linear infinite;
  }

  @keyframes refresh-spin {
    to {
      rotate: 360deg;
    }
  }

  .icon-btn:focus-visible {
    outline: 2px solid var(--accent-strong);
    outline-offset: 1px;
  }

  .icon-btn.active {
    color: var(--accent-strong);
  }

  .icon-btn .badge {
    position: absolute;
    top: -4px;
    right: -4px;
    min-width: 16px;
    height: 16px;
    padding: 0 4px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--radius-control);
    background: var(--red);
    color: var(--mantle);
    font-size: var(--font-meta);
    font-weight: 700;
    font-family: "Google Sans Flex", system-ui, sans-serif;
  }

  .badge {
    transition: transform 0.15s ease;
  }

  .header-nav {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-left: 14px;
    min-width: 0;
  }

  /* Tag+class beats shared.css `button[class] { background: transparent }`. */
  button.toolbar-btn {
    height: var(--hit-step);
    min-height: var(--hit-step);
    padding: 0 16px;
    border: none;
    border-radius: 8px;
    background: var(--surface-base);
    color: var(--text);
    font-family: "Google Sans Flex", system-ui, sans-serif;
    font-size: var(--font-body);
    cursor: pointer;
    transition: background 0.15s ease;
  }

  button.toolbar-btn:hover {
    background: var(--surface1);
  }

  button.toolbar-btn:focus-visible {
    outline: 2px solid var(--accent-strong);
    outline-offset: 1px;
  }

  .schedule-date-wrap {
    position: relative;
    display: inline-flex;
    min-width: 0;
  }

  button.toolbar-btn.schedule-date-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    max-width: min(280px, 46vw);
    padding: 0 12px;
  }

  .schedule-date-label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    line-height: 1;
  }

  button.toolbar-btn.schedule-date-btn > :global(.fsp-icon) {
    flex-shrink: 0;
    color: var(--text-secondary);
  }

  .settings-wrap {
    position: relative;
  }

  /*
   * display:contents on .settings-layer puts fixed scrim + absolute pop as
   * wrap children. Elevate wrap so scrim z-19 stays inside this context and
   * cannot paint above the pop (shell itself is only z-index: 2).
   */
  .settings-wrap:has(:global(.settings-scrim)) {
    z-index: 26;
  }

  .settings-wrap-anchor {
    position: absolute;
    top: 0;
    right: 0;
    width: 0;
    height: 100%;
    pointer-events: none;
  }

  /* display:contents → no .settings-layer box; hit children directly. */
  .settings-wrap-anchor :global(.settings-scrim),
  .settings-wrap-anchor :global(.settings-pop) {
    pointer-events: auto;
  }

  .overflow-wrap {
    position: relative;
  }

  .overflow-pop {
    position: absolute;
    top: calc(100% + 8px);
    right: 0;
    z-index: 20;
    min-width: 200px;
    padding: 6px;
    background: var(--base);
    border: 1px solid var(--border-strong);
    border-radius: 12px;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
    transform-origin: top right;
  }

  .overflow-item {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    margin: 0;
    padding: 10px 12px;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--text);
    font-family: "Google Sans Flex", system-ui, sans-serif;
    font-size: var(--font-body);
    font-weight: 500;
    text-align: left;
    cursor: pointer;
  }

  .overflow-item:hover,
  .overflow-item:focus-visible {
    background: var(--surface-hover);
  }

  .overflow-item:focus-visible {
    outline: 2px solid var(--accent-strong);
    outline-offset: -2px;
  }

  .overflow-item.active {
    color: var(--accent-strong);
  }

  .overflow-item.spinning > :global(.fsp-icon) {
    animation: refresh-spin 2.2s linear infinite;
  }

  .overflow-count {
    margin-left: auto;
    min-width: 18px;
    padding: 0 5px;
    border-radius: var(--radius-control);
    background: var(--red);
    color: var(--mantle);
    font-size: var(--font-meta);
    font-weight: 700;
    line-height: 18px;
    text-align: center;
  }

  @media (max-width: 768px) {
    .header {
      padding: 10px 16px;
    }

    .header-nav {
      margin-left: 8px;
      gap: 6px;
    }

    button.toolbar-btn {
      padding: 0 12px;
      font-size: var(--font-label);
    }

    button.toolbar-btn.schedule-date-btn {
      padding: 0 10px;
      gap: 6px;
      max-width: 48vw;
      font-size: var(--font-label);
    }
  }
</style>
