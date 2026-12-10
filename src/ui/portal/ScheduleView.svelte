<script lang="ts">
  // SPDX-License-Identifier: AGPL-3.0-only
  // Copyright (C) 2026 thetommylong

  import { Temporal } from "@js-temporal/polyfill";
  import { runtime } from "../../adapters/runtime.svelte";
  import type { ScheduleEntry } from "../../types/portal";
  import { noteFetchFailure } from "../../offline";
  import { readWeek, writeWeek } from "../../scheduleCache";
  import { i18n, t } from "../../i18n.svelte";
  import { getWeek } from "./dateHelper";
  import LessonCard from "./LessonCard.svelte";
  import LessonPopup from "./LessonPopup.svelte";
  import { trackPageLoading } from "./pageLoading.svelte";
  import Skeleton from "./Skeleton.svelte";

  let {
    studentId,
    ondatelabel,
  }: {
    studentId: string;
    /** ISO value for the picker + display label (week range on desktop). */
    ondatelabel?: (info: { iso: string; label: string; week: boolean }) => void;
  } = $props();

  const HOUR_PX = 96;
  const DEFAULT_START_HOUR = 7;
  const DEFAULT_END_HOUR = 19;
  const DAY_HEADER_H = 36;

  let selectedDate = $state(Temporal.Now.plainDateISO());
  let entries = $state<ScheduleEntry[]>([]);
  let loading = $state(false);
  let loadFailed = $state(false);

  trackPageLoading(() => loading);
  let nowMinutes = $state(minutesNow());
  let scroller: HTMLDivElement | undefined = $state();
  let lastAutoScrollKey = "";

  const cache = new Map<string, ScheduleEntry[]>();

  const mq = window.matchMedia("(min-width: 1024px)");
  let isDesktop = $state(mq.matches);

  function minutesNow(): number {
    const now = Temporal.Now.plainTimeISO();
    return now.hour * 60 + now.minute + now.second / 60;
  }

  async function load(date: Temporal.PlainDate, force = false): Promise<void> {
    const [monday] = getWeek(date);
    const key = monday.toString();
    loadFailed = false;

    if (!force) {
      const cached = cache.get(key);
      if (cached) {
        entries = cached;
        return;
      }
      const stored = readWeek(studentId, key);
      if (stored) {
        cache.set(key, stored.entries);
        entries = stored.entries;
        // fall through: revalidate in background
      }
    }

    // Force refresh always hits the network and shows the header spin.
    if (force || !cache.has(key)) {
      loading = true;
    }
    try {
      const sunday = monday.add({ days: 6 });
      const data = await runtime.adapter.getCalendarByStudentAndDateRange(
        studentId,
        monday.toString(),
        sunday.toString(),
      );
      cache.set(key, data);
      writeWeek(studentId, key, data);
      if (getWeek(selectedDate)[0].toString() === key) {
        entries = data;
      }
    } catch (err) {
      if (!cache.has(key)) loadFailed = true;
      noteFetchFailure(err, {
        hasCache: cache.has(key),
        failMessage: t("toast.timetableFailed"),
        offlineMessage: t("toast.offline"),
      });
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    void load(selectedDate);
  });

  $effect(() => {
    const onChange = () => {
      isDesktop = mq.matches;
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  });

  $effect(() => {
    // Minute boundary is enough for the now-line; 1s re-rendered the whole grid.
    let intervalId = 0;
    const tick = () => {
      nowMinutes = minutesNow();
    };
    const msToNextMinute = 60_000 - (Date.now() % 60_000) + 50;
    const timeoutId = window.setTimeout(() => {
      tick();
      intervalId = window.setInterval(tick, 60_000);
    }, msToNextMinute);
    return () => {
      window.clearTimeout(timeoutId);
      window.clearInterval(intervalId);
    };
  });

  let selectedEntry = $state<ScheduleEntry | null>(null);
  let checkingId = $state<string | null>(null);
  let lastTrigger = $state<HTMLElement>();

  async function checkEntry(id: string): Promise<void> {
    const [monday] = getWeek(selectedDate);
    checkingId = id;
    try {
      const sunday = monday.add({ days: 6 });
      const data = await runtime.adapter.getCalendarByStudentAndDateRange(
        studentId,
        monday.toString(),
        sunday.toString(),
      );
      cache.set(monday.toString(), data);
      writeWeek(studentId, monday.toString(), data);
      entries = data;
      selectedEntry = data.find((e) => e.id === id) ?? selectedEntry;
    } catch {
      // aggressive cache: keep what we have
    } finally {
      checkingId = null;
    }
  }

  function openEntry(entry: ScheduleEntry) {
    lastTrigger = document.activeElement as HTMLElement;
    selectedEntry = entry;
    void checkEntry(entry.id);
  }

  function closeEntry() {
    selectedEntry = null;
    requestAnimationFrame(() => lastTrigger?.focus());
  }

  const range = $derived.by(() => {
    let startMin = DEFAULT_START_HOUR * 60;
    let endMin = DEFAULT_END_HOUR * 60;
    for (const e of entries) {
      const s = Temporal.PlainDateTime.from(e.startDateTime);
      const en = Temporal.PlainDateTime.from(e.endDateTime);
      startMin = Math.min(startMin, s.hour * 60);
      endMin = Math.max(endMin, en.hour * 60 + en.minute);
    }
    return {
      startMin,
      endMin: Math.max(endMin, startMin + 60),
    };
  });

  const gridHeight = $derived(((range.endMin - range.startMin) / 60) * HOUR_PX);

  const hours = $derived.by(() => {
    const list: number[] = [];
    for (let m = range.startMin; m < range.endMin; m += 60) {
      list.push(m / 60);
    }
    return list;
  });

  const weekDays = $derived.by(() => {
    const [monday] = getWeek(selectedDate);
    return Array.from({ length: 7 }, (_, i) => monday.add({ days: i }));
  });

  const dayEntries = $derived(
    entries.filter((e) => e.date.slice(0, 10) === selectedDate.toString()),
  );

  const dayList = $derived(sortedEntries(dayEntries));

  function entriesFor(date: Temporal.PlainDate): ScheduleEntry[] {
    return entries.filter((e) => e.date.slice(0, 10) === date.toString());
  }

  /** Deterministic fake lesson blocks for cold-load skeleton (stable across re-renders). */
  function skeletonLessonsForDay(
    dayIndex: number,
    maxHeight: number,
  ): { key: string; top: number; height: number }[] {
    const count = 1 + ((dayIndex * 2 + 1) % 3);
    const out: { key: string; top: number; height: number }[] = [];
    let cursor = (1 + (dayIndex % 3)) * HOUR_PX;
    for (let i = 0; i < count; i++) {
      const height = (1.25 + ((dayIndex + i) % 3) * 0.5) * HOUR_PX;
      if (cursor + height > maxHeight - 8) break;
      out.push({ key: `sk-${dayIndex}-${i}`, top: cursor, height });
      cursor += height + (0.5 + ((dayIndex + i) % 2) * 0.5) * HOUR_PX;
    }
    return out;
  }

  const todayIso = Temporal.Now.plainDateISO().toString();

  const isToday = $derived(selectedDate.toString() === todayIso);

  const nowInRange = $derived(
    nowMinutes >= range.startMin && nowMinutes <= range.endMin,
  );

  const nowLineTop = $derived(((nowMinutes - range.startMin) / 60) * HOUR_PX);

  const weekHasToday = $derived(
    weekDays.some((day) => day.toString() === todayIso),
  );

  $effect(() => {
    if (isDesktop) {
      const mon = weekDays[0]!;
      const sun = weekDays[6]!;
      const fmt = (d: Temporal.PlainDate) =>
        d.toLocaleString(i18n.locale, { month: "short", day: "numeric" });
      ondatelabel?.({
        iso: mon.toString(),
        label: `${fmt(mon)} – ${fmt(sun)}`,
        week: true,
      });
      return;
    }
    ondatelabel?.({
      iso: selectedDate.toString(),
      label: selectedDate.toLocaleString(i18n.locale, {
        weekday: "short",
        month: "short",
        day: "numeric",
      }),
      week: false,
    });
  });

  export function goToday() {
    selectedDate = Temporal.Now.plainDateISO();
  }

  export function setDate(iso: string) {
    try {
      const picked = Temporal.PlainDate.from(iso);
      // Desktop week grid: land on Monday so the picker value matches the label.
      selectedDate = isDesktop ? getWeek(picked)[0]! : picked;
    } catch {
      /* ignore malformed picker values */
    }
  }

  export function refresh() {
    void load(selectedDate, true);
  }

  function eventTop(entry: ScheduleEntry): number {
    const s = Temporal.PlainDateTime.from(entry.startDateTime);
    return ((s.hour * 60 + s.minute - range.startMin) / 60) * HOUR_PX;
  }

  function eventHeight(entry: ScheduleEntry): number {
    const s = Temporal.PlainDateTime.from(entry.startDateTime);
    const e = Temporal.PlainDateTime.from(entry.endDateTime);
    const duration = e.hour * 60 + e.minute - (s.hour * 60 + s.minute);
    return Math.max((duration / 60) * HOUR_PX, 56);
  }

  let heightOverrides = $state(new Map<string, number>());

  const EVENT_GAP = 4;

  function sortedEntries(list: ScheduleEntry[]): ScheduleEntry[] {
    return [...list].sort((a, b) => eventTop(a) - eventTop(b));
  }

  function maxGrowth(list: ScheduleEntry[], i: number): number {
    const top = eventTop(list[i]);
    const nextTop = i + 1 < list.length ? eventTop(list[i + 1]) : gridHeight;
    return Math.max(nextTop - EVENT_GAP, top) - top;
  }

  function effectiveHeight(list: ScheduleEntry[], i: number): number {
    const base = eventHeight(list[i]);
    const need = heightOverrides.get(list[i].id);
    if (!need || need <= base) return base;
    return Math.min(need, maxGrowth(list, i));
  }

  function handleNeed(id: string, px: number) {
    if ((heightOverrides.get(id) ?? 0) >= px) return;
    const next = new Map(heightOverrides);
    next.set(id, px);
    heightOverrides = next;
  }

  function formatHour(hour: number): string {
    return `${String(hour).padStart(2, "0")}:00`;
  }

  function dayHeaderLabel(date: Temporal.PlainDate): string {
    return date.toLocaleString(i18n.locale, { weekday: "short" });
  }

  $effect(() => {
    if (!scroller) return;
    const key = `${selectedDate.toString()}:${range.startMin}:${range.endMin}`;
    if (key === lastAutoScrollKey) return;
    lastAutoScrollKey = key;
    const anchor =
      selectedDate.toString() === todayIso ? nowMinutes : range.startMin + 60;
    const target = ((anchor - range.startMin) / 60) * HOUR_PX - HOUR_PX * 1.5;
    scroller.scrollTop = Math.max(0, target);
  });
</script>

<div
  class="schedule"
  class:schedule-skeleton={loading && entries.length === 0}
  aria-busy={loading && entries.length === 0}
>
  {#if loading && entries.length === 0}
    <span class="sk-sr">{t("status.loading")}</span>
  {/if}
  {#if loadFailed && entries.length === 0 && !loading}
    <div class="load-failed" role="alert">
      <p>{t("status.loadFailed")}</p>
      <button
        type="button"
        class="load-failed-retry"
        onclick={() => void load(selectedDate, true)}
        >{t("status.retry")}</button
      >
    </div>
  {:else}
    <div class="schedule-body" bind:this={scroller}>
      {#if isDesktop}
        <div
          class="schedule-inner"
          style="height: {gridHeight + DAY_HEADER_H}px"
        >
          <div class="time-gutter">
            <div
              class="time-gutter-corner"
              aria-hidden="true"
              style="height: {DAY_HEADER_H}px"
            ></div>
            {#each hours as hour (hour)}
              <span
                class="time-label"
                aria-hidden="true"
                style="top: {DAY_HEADER_H +
                  ((hour * 60 - range.startMin) / 60) * HOUR_PX}px"
              >
                {formatHour(hour)}
              </span>
            {/each}
          </div>

          <div class="week-main">
            <div class="day-headers">
              {#each weekDays as day (day.toString())}
                <div
                  class="day-header"
                  class:today={day.toString() === todayIso}
                >
                  <span class="day-header-name">{dayHeaderLabel(day)}</span>
                  <span class="day-header-num">{day.day}</span>
                </div>
              {/each}
            </div>

            <div
              class="day-grid week-grid"
              style="height: {gridHeight}px; grid-template-columns: repeat(7, 1fr)"
            >
              {#each weekDays as day, di (day.toString())}
                {@const list = sortedEntries(entriesFor(day))}
                <div class="day-column">
                  <div class="events">
                    {#if loading && entries.length === 0}
                      {#each skeletonLessonsForDay(di, gridHeight) as block (block.key)}
                        {@render skeletonLesson(block.top, block.height)}
                      {/each}
                    {:else}
                      {#each list as entry, i (entry.id)}
                        <div
                          class="event"
                          style="top: {eventTop(
                            entry,
                          )}px; height: {effectiveHeight(list, i)}px"
                        >
                          <LessonCard
                            {entry}
                            height={effectiveHeight(list, i)}
                            onneed={handleNeed}
                            onopen={() => openEntry(entry)}
                          />
                        </div>
                      {/each}
                    {/if}
                  </div>
                </div>
              {/each}

              {#if weekHasToday && nowInRange && !(loading && entries.length === 0)}
                <div
                  class="now-line-row"
                  aria-hidden="true"
                  style="top: {nowLineTop}px"
                >
                  {#each weekDays as day (day.toString())}
                    <div
                      class="now-line-seg"
                      class:current={day.toString() === todayIso}
                    >
                      {#if day.toString() === todayIso}
                        <span class="now-dot"></span>
                      {/if}
                    </div>
                  {/each}
                </div>
              {/if}
            </div>
          </div>
        </div>
      {:else}
        <div class="schedule-inner" style="height: {gridHeight}px">
          <div class="time-gutter">
            {#each hours as hour (hour)}
              <span
                class="time-label"
                aria-hidden="true"
                style="top: {((hour * 60 - range.startMin) / 60) * HOUR_PX}px"
              >
                {formatHour(hour)}
              </span>
            {/each}
          </div>

          <div class="day-grid">
            <div class="events">
              {#if loading && entries.length === 0}
                {#each skeletonLessonsForDay(selectedDate.dayOfWeek % 7, gridHeight) as block (block.key)}
                  {@render skeletonLesson(block.top, block.height)}
                {/each}
              {:else}
                {#each dayList as entry, i (entry.id)}
                  <div
                    class="event"
                    style="top: {eventTop(entry)}px; height: {effectiveHeight(
                      dayList,
                      i,
                    )}px"
                  >
                    <LessonCard
                      {entry}
                      height={effectiveHeight(dayList, i)}
                      onneed={handleNeed}
                      onopen={() => openEntry(entry)}
                    />
                  </div>
                {/each}
              {/if}
            </div>
            {#if isToday && nowInRange && !(loading && entries.length === 0)}
              <div
                class="now-line"
                aria-hidden="true"
                style="top: {nowLineTop}px"
              >
                <span class="now-dot"></span>
              </div>
            {/if}

            {#if !loading && dayEntries.length === 0}
              <div class="schedule-empty" role="status">
                {t("schedule.noClasses")}
              </div>
            {/if}
          </div>
        </div>
      {/if}
    </div>
  {/if}
</div>

{#snippet skeletonLesson(top: number, height: number)}
  <div
    class="event sk-lesson"
    style="top: {top}px; height: {height}px"
    aria-hidden="true"
  >
    <Skeleton height="14px" width="70%" radius="var(--radius-control)" />
    <Skeleton height="11px" width="45%" radius="var(--radius-control)" />
    {#if height >= HOUR_PX * 1.5}
      <Skeleton height="11px" width="55%" radius="var(--radius-control)" />
    {/if}
  </div>
{/snippet}

{#if selectedEntry}
  <LessonPopup
    entry={selectedEntry}
    checking={checkingId === selectedEntry.id}
    onclose={closeEntry}
  />
{/if}

<style>
  .schedule {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
  }

  .schedule-body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    border-top: 1px solid var(--border-subtle);
    position: relative;
  }

  .schedule-inner {
    position: relative;
    display: flex;
    min-height: 100%;
  }

  .time-gutter {
    position: relative;
    width: 64px;
    flex-shrink: 0;
  }

  /* Sticky cap aligned with .day-headers so hour labels don't scroll past. */
  .time-gutter-corner {
    position: sticky;
    top: 0;
    z-index: 6;
    background: var(--mantle);
    border-bottom: 1px solid var(--border-subtle);
  }

  .time-label {
    position: absolute;
    right: 10px;
    transform: translateY(-50%);
    font-size: var(--font-meta);
    color: var(--text-secondary);
    user-select: none;
  }

  .day-grid {
    position: relative;
    flex: 1;
    border-left: 1px solid var(--border-subtle);
    background-image:
      linear-gradient(var(--border-strong) 1px, transparent 1px),
      linear-gradient(var(--border-subtle) 1px, transparent 1px);
    background-size:
      100% 96px,
      100% 48px;
  }

  .week-main {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
  }

  .day-headers {
    position: sticky;
    top: 0;
    z-index: 5;
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    height: 36px;
    background: var(--mantle);
    border-bottom: 1px solid var(--border-subtle);
  }

  .day-header {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    font-size: var(--font-meta);
    color: var(--text-secondary);
    user-select: none;
  }

  .day-header.today {
    color: var(--accent);
    font-weight: 600;
  }

  .week-grid {
    display: grid;
  }

  .day-column {
    position: relative;
    min-width: 0;
    border-left: 1px solid var(--border-subtle);
  }

  .events {
    position: absolute;
    inset: 0;
    z-index: 1;
    padding: 2px 0;
  }

  .event {
    position: absolute;
    left: 8px;
    right: 16px;
    min-height: 56px;
    box-sizing: border-box;
    padding-bottom: 4px;
  }

  .sk-lesson {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-height: 0;
    background: var(--base);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-card);
    padding: 10px 12px;
    box-sizing: border-box;
    pointer-events: none;
  }

  /* Over cards; off-today stays dim so the current column reads first. */
  .now-line-row {
    position: absolute;
    left: 0;
    right: 0;
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    height: 2px;
    z-index: 3;
    pointer-events: none;
    transition: top 1s linear;
  }

  @media (prefers-reduced-motion: reduce) {
    .now-line-row,
    .now-line {
      transition: none;
    }
  }

  .now-line-seg {
    position: relative;
    height: 2px;
    background: color-mix(in srgb, var(--red) 40%, transparent);
  }

  .now-line-seg.current {
    background: var(--red);
  }

  .now-line {
    position: absolute;
    left: 0;
    right: 0;
    height: 2px;
    background: var(--red);
    z-index: 3;
    pointer-events: none;
    transition: top 1s linear;
  }

  .now-dot {
    position: absolute;
    left: -4px;
    top: -3px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--red);
  }

  .schedule-empty {
    position: absolute;
    inset: 96px 0 0;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--text-secondary);
    font-size: var(--font-body);
    user-select: none;
  }

  @media (max-width: 768px) {
    .time-label {
      right: 6px;
    }

    .event {
      left: 6px;
      right: 6px;
    }
  }
</style>
