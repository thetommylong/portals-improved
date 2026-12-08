<script lang="ts">
  // SPDX-License-Identifier: AGPL-3.0-only
  // Copyright (C) 2026 thetommylong

  import { runtime } from "../../adapters/runtime.svelte";
  import type { Club, Term } from "../../types/portal";
  import { cacheKey, readListCache, writeListCache } from "../../listCache";
  import { noteFetchFailure } from "../../offline";
  import { i18n, t } from "../../i18n.svelte";
  import { loadCampusTerms } from "./campusTerms";
  import { formatPortalDate } from "./dateHelper";
  import MarksGridSkeleton from "./MarksGridSkeleton.svelte";
  import { columnCount, packColumns } from "./masonry";
  import { trackPageLoading } from "./pageLoading.svelte";
  import { groupTerms } from "./termGroups";

  let { studentId }: { studentId: string } = $props();

  let terms = $state<Term[]>([]);
  let selectedTermId = $state("");
  let clubs = $state<Club[]>([]);
  let loading = $state(false);
  let loadFailed = $state(false);

  trackPageLoading(() => loading);
  let gridWidth = $state(0);

  let termPicked = false;

  const sortedTerms = $derived(
    [...new Map(terms.map((t) => [t.termId, t])).values()].sort((a, b) =>
      b.startDate.localeCompare(a.startDate),
    ),
  );

  const termGroups = $derived(groupTerms(sortedTerms));

  const colCount = $derived(columnCount(gridWidth));
  const columns = $derived(packColumns(clubs, colCount));

  function fmtDate(iso: string | null): string {
    return formatPortalDate(iso, i18n.locale);
  }

  async function init() {
    await loadCampusTerms(
      (nextTerms, nextId) => {
        terms = nextTerms;
        selectedTermId = nextId;
      },
      () => ({ selectedTermId, termPicked }),
    );
  }

  void init();

  async function load(termId: string, force = false): Promise<void> {
    const term = terms.find((t) => t.termId === termId);
    if (!term) {
      clubs = [];
      return;
    }

    const key = cacheKey("clubs", studentId, termId);
    let cached: Club[] | null = null;
    if (!force) {
      cached = readListCache<Club[]>(key);
      if (cached) clubs = cached;
    }

    loading = true;
    loadFailed = false;
    try {
      const data = await runtime.adapter.getClubsByTerm(termId, studentId);
      clubs = data;
      writeListCache(key, data);
    } catch (err) {
      const hasCache = !!cached || clubs.length > 0;
      if (!hasCache) loadFailed = true;
      noteFetchFailure(err, {
        hasCache,
        failMessage: t("toast.clubsFailed"),
        offlineMessage: t("toast.offline"),
      });
    } finally {
      loading = false;
    }
  }

  export function refresh(): void {
    void load(selectedTermId, true);
  }

  $effect(() => {
    void load(selectedTermId);
  });
</script>

<div class="marks">
  <div class="marks-toolbar">
    <label class="marks-label" for="clubs-term">{t("label.term")}</label>
    <select
      id="clubs-term"
      class="marks-select"
      bind:value={selectedTermId}
      onchange={() => (termPicked = true)}
    >
      {#each termGroups as group, gi (group.label ?? `main-${gi}`)}
        {#if group.label}
          <optgroup label={group.label}>
            {#each group.items as term (term.termId)}
              <option value={term.termId}>{term.semesterName}</option>
            {/each}
          </optgroup>
        {:else}
          {#each group.items as term (term.termId)}
            <option value={term.termId}>{term.semesterName}</option>
          {/each}
        {/if}
      {/each}
    </select>
  </div>

  <div class="marks-body">
    {#if loading}
      <MarksGridSkeleton />
    {:else if loadFailed}
      <div class="load-failed" role="alert">
        <p>{t("status.loadFailed")}</p>
        <button type="button" class="load-failed-retry" onclick={refresh}
          >{t("status.retry")}</button
        >
      </div>
    {:else if clubs.length === 0}
      <p class="marks-empty" role="status">{t("clubs.empty")}</p>
    {:else}
      <div
        class="marks-grid"
        role="group"
        aria-label={t("clubs.gridAria")}
        bind:clientWidth={gridWidth}
      >
        {#each columns as col, ci (ci)}
          <div class="marks-col">
            {#each col as club (club.clubId)}
              <article class="mark-card">
                <header class="mark-card-head">
                  <h3 class="mark-card-title">{club.clubName}</h3>
                </header>
                <section class="mark-section">
                  <span class="mark-label">{t("label.created")}</span>
                  <span class="fb-text">{fmtDate(club.createdDate)}</span>
                </section>
              </article>
            {/each}
          </div>
        {/each}
      </div>
    {/if}
  </div>
</div>
