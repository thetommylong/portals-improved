<script lang="ts">
  // SPDX-License-Identifier: AGPL-3.0-only
  // Copyright (C) 2026 thetommylong

  import { Temporal } from "@js-temporal/polyfill";
  import { scale } from "svelte/transition";
  import type { ScheduleEntry } from "../../types/portal";
  import { runtime } from "../../adapters/runtime.svelte";
  import { i18n, t } from "../../i18n.svelte";
  import { validateOutboundUrl } from "../../sdk/outbound-url";
  import Icon from "../Icon.svelte";
  import { blockCancel, dismissBackdrop, modalDialog } from "./overlayFocus";
  import { scalePop } from "./popTransition";

  let {
    entry,
    checking,
    onclose,
  }: {
    entry: ScheduleEntry;
    checking: boolean;
    onclose: () => void;
  } = $props();

  /** https / loopback-http only; hide LMS link for javascript:/data:/etc. */
  const safeLmsHref = $derived.by(() => {
    if (!entry.eduNextUrl) return null;
    try {
      return validateOutboundUrl(entry.eduNextUrl);
    } catch {
      return null;
    }
  });

  const dateLabel = $derived.by(() => {
    const d = Temporal.PlainDateTime.from(entry.startDateTime);
    const e = Temporal.PlainDateTime.from(entry.endDateTime);
    const day = d.toLocaleString(i18n.locale, {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
    const pad = (n: number) => n.toString().padStart(2, "0");
    return `${day} · ${pad(d.hour)}:${pad(d.minute)}–${pad(e.hour)}:${pad(e.minute)}`;
  });

  const attendanceBadge = $derived.by(() => {
    const end = Temporal.PlainDateTime.from(entry.endDateTime);
    const now = Temporal.Now.plainDateTimeISO();
    if (Temporal.PlainDateTime.compare(end, now) > 0) return null;
    switch (entry.status) {
      case "PRESENT":
        return { label: t("attendance.present"), cls: "present" };
      case "LATE":
        return { label: t("attendance.late"), cls: "late" };
      case "ABSENT":
        return { label: t("attendance.absent"), cls: "absent" };
      case "STUDY_LEAVE":
        return { label: t("attendance.excused"), cls: "study-leave" };
    }
  });

  function openIfAllowed(raw: string): void {
    try {
      const safe = validateOutboundUrl(raw);
      window.open(safe, "_blank", "noopener,noreferrer");
    } catch {
      // Reject javascript:/data:/non-allowlisted schemes — do not open.
    }
  }

  async function onSsoClick(e: MouseEvent) {
    if (!safeLmsHref) return;
    e.preventDefault();
    try {
      const url = await runtime.adapter.buildSsoUrl(safeLmsHref);
      openIfAllowed(url);
    } catch {
      openIfAllowed(safeLmsHref);
    }
  }
</script>

<dialog
  class="popup"
  aria-label={entry.subjectName}
  use:modalDialog
  onclick={dismissBackdrop(onclose)}
  oncancel={blockCancel(onclose)}
  transition:scale|global={scalePop()}
>
  <div class="popup-header">
    <div class="popup-title">
      <p class="popup-subject">{entry.subjectName}</p>
      <p class="popup-meta">{entry.roomNo} · {entry.lecturerName}</p>
    </div>
    <div class="popup-when">
      <button
        type="button"
        class="popup-close"
        aria-label={t("aria.close")}
        onclick={onclose}
      >
        <Icon name="close" size={22} />
      </button>
      <p class="popup-date">{dateLabel}</p>
    </div>
  </div>

  <div class="popup-body">
    {#if entry.schedulePlanContent}
      <section>
        <h3>{t("popup.plan")}</h3>
        <p>{entry.schedulePlanContent}</p>
      </section>
    {/if}

    <section>
      <h3>
        {t("popup.teacherComment")}
        {#if checking}<span class="popup-checking">{t("popup.checking")}</span
          >{/if}
      </h3>
      <p class:empty={!entry.comment}>
        {entry.comment ?? "—"}
      </p>
    </section>

    {#if entry.proctorComment}
      <section>
        <h3>{t("popup.proctor")}</h3>
        <p>{entry.proctorComment}</p>
      </section>
    {/if}

    <section>
      <h3>
        {t("popup.absenceRequest")}
        {#if checking}<span class="popup-checking">{t("popup.checking")}</span
          >{/if}
      </h3>
      <p class:empty={!entry.hasAbsenceRequest}>
        {entry.hasAbsenceRequest
          ? (entry.absenceRequestReason ?? t("popup.requested"))
          : t("popup.none")}
      </p>
    </section>

    <div class="popup-footer">
      <span class="popup-class">
        {entry.className}
        {#if attendanceBadge}
          <span class="dot"></span>
          <span class="att-badge att-{attendanceBadge.cls}"
            >{attendanceBadge.label}</span
          >
        {/if}
      </span>
      {#if safeLmsHref}
        <a
          class="popup-link"
          href={safeLmsHref}
          target="_blank"
          rel="noopener noreferrer"
          onclick={onSsoClick}
        >
          {t("popup.openLms")}
        </a>
      {/if}
    </div>
  </div>
</dialog>

<style>
  .popup:modal {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: min(640px, calc(100vw - 48px));
    max-width: calc(100vw - 48px);
    max-height: calc(100vh - 48px);
    margin: auto;
    overflow: auto;
    padding: 36px;
    border-radius: 16px;
    background: var(--base);
    color: var(--text);
    border: 1px solid var(--border-subtle);
    font-family: "Google Sans Flex", system-ui, sans-serif;
  }

  .popup::backdrop {
    background: color-mix(in srgb, var(--mantle) 70%, transparent);
  }

  .popup-header {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 0.5fr);
    gap: 8px;
  }

  .popup-title {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  .popup-subject {
    font-size: var(--font-title);
    color: var(--text);
    word-break: normal;
    overflow-wrap: break-word;
  }

  .popup-meta {
    font-size: var(--font-label);
    color: var(--text-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .popup-when {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
    min-width: 0;
  }

  .popup-close {
    display: inline-grid;
    place-items: center;
    width: var(--hit-close);
    height: var(--hit-close);
    padding: 0;
    border-radius: 8px;
    background: transparent;
    border: none;
    color: inherit;
    cursor: pointer;
    opacity: 0.7;
    transition:
      opacity 0.15s ease,
      background 0.15s ease;
  }

  .popup-close > :global(.fsp-icon) {
    display: block;
    translate: 0 -0.5px;
  }

  .popup-close:hover {
    opacity: 1;
    background: var(--border-strong);
  }

  .popup-date {
    font-size: var(--font-label);
    color: var(--text-secondary);
    white-space: nowrap;
  }

  .popup-body {
    display: flex;
    flex-direction: column;
    gap: 14px;
    min-height: 240px;
  }

  .popup-body section h3 {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin-bottom: 3px;
    font-size: var(--font-meta);
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--text-secondary);
  }

  .popup-body section p {
    font-size: var(--font-body);
    line-height: 1.45;
    color: var(--text);
    word-break: normal;
    overflow-wrap: break-word;
  }

  .popup-body section p.empty {
    color: var(--text-secondary);
  }

  .popup-checking {
    font-size: var(--font-meta);
    font-weight: 400;
    letter-spacing: normal;
    text-transform: none;
    color: var(--text-secondary);
  }

  .popup-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-top: auto;
    padding-top: 6px;
  }

  .popup-class .dot {
    width: 2px;
    height: 2px;
    border-radius: 50%;
    background: var(--surface-sunken);
    flex-shrink: 0;
  }

  .popup-class {
    font-size: var(--font-label);
    color: var(--text-secondary);
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .att-badge {
    font-size: var(--font-meta);
    font-weight: 700;
    border-radius: var(--radius-control);
    padding: 2px 8px;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .att-badge.present {
    color: var(--info-ink);
    background: color-mix(in srgb, var(--green) 12%, transparent);
  }

  .att-badge.late {
    color: var(--warning-ink);
    background: color-mix(in srgb, var(--yellow) 12%, transparent);
  }

  .att-badge.absent {
    color: var(--danger-ink);
    background: color-mix(in srgb, var(--red) 12%, transparent);
  }

  .att-badge.study-leave {
    color: var(--info-ink);
    background: color-mix(in srgb, var(--green) 12%, transparent);
  }

  .popup-link {
    font-size: var(--font-label);
    font-weight: 600;
    color: var(--info-ink);
    text-decoration: none;
  }

  .popup-link:hover {
    text-decoration: underline;
  }

  @media (max-width: 768px) {
    .popup:modal {
      width: min(640px, calc(100vw - 24px));
      max-width: calc(100vw - 24px);
      max-height: calc(100vh - 24px);
      padding: 20px;
      border-radius: 12px;
    }
  }
</style>
