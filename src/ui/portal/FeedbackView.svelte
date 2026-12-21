<script lang="ts">
  // SPDX-License-Identifier: AGPL-3.0-only
  // Copyright (C) 2026 thetommylong

  import { runtime } from "../../adapters/runtime.svelte";
  import type { FeedbackCampaign, FeedbackForm } from "../../types/portal";
  import { cacheKey, readListCache, writeListCache } from "../../listCache";
  import { noteFetchFailure } from "../../offline";
  import { notify } from "../../notifications";
  import { i18n, t } from "../../i18n.svelte";
  import { formatPortalDate } from "./dateHelper";
  import CardListSkeleton from "./CardListSkeleton.svelte";
  import { trackPageLoading } from "./pageLoading.svelte";
  import FeedbackFormView from "./FeedbackForm.svelte";

  let { studentId }: { studentId: string } = $props();

  let pending = $state<FeedbackCampaign[]>([]);
  let submitted = $state<FeedbackCampaign[]>([]);
  let loading = $state(false);
  let loadFailed = $state(false);

  trackPageLoading(() => loading);

  let active: FeedbackCampaign | null = $state(null);
  let form: FeedbackForm | null = $state(null);
  let viewing = $state(false);
  let lastTrigger = $state<HTMLElement>();

  const byName = (a: FeedbackCampaign, b: FeedbackCampaign) =>
    a.name.localeCompare(b.name) || a.code.localeCompare(b.code);

  const sortedPending = $derived([...pending].sort(byName));
  const sortedSubmitted = $derived([...submitted].sort(byName));

  function fmtDate(iso: string): string {
    return formatPortalDate(iso, i18n.locale);
  }

  async function load(force = false): Promise<void> {
    loading = true;
    loadFailed = false;
    const key = cacheKey("feedback2024", studentId);
    let cached: {
      pending: FeedbackCampaign[];
      submitted: FeedbackCampaign[];
    } | null = null;
    if (!force) {
      cached = readListCache(key);
      if (cached) {
        pending = cached.pending;
        submitted = cached.submitted;
      }
    }
    try {
      const data = await runtime.adapter.getFeedbackStatus(studentId);
      pending = data.pending;
      submitted = data.submitted;
      writeListCache(key, data);
    } catch (err) {
      const hasCache = !!cached || pending.length > 0 || submitted.length > 0;
      if (!hasCache) loadFailed = true;
      noteFetchFailure(err, {
        hasCache,
        failMessage: t("toast.feedbackFailed"),
        offlineMessage: t("toast.offline"),
      });
    } finally {
      loading = false;
    }
  }

  export function refresh(): void {
    void load(true);
  }

  void load();

  async function openForm(
    campaign: FeedbackCampaign,
    readonly = false,
  ): Promise<void> {
    lastTrigger = document.activeElement as HTMLElement;
    try {
      form = await runtime.adapter.getFeedbackForm(
        studentId,
        campaign.feedbackId,
      );
      viewing = readonly;
      active = campaign;
    } catch {
      notify(t("toast.feedbackOpenFailed"), "error");
      active = null;
      form = null;
      viewing = false;
    }
  }

  function closeForm(): void {
    if (!active) return;
    active = null;
    form = null;
    viewing = false;
    requestAnimationFrame(() => lastTrigger?.focus());
    void load();
  }
</script>

<div class="feedback">
  <div class="feedback-body">
    {#if loading}
      <CardListSkeleton />
    {:else if loadFailed}
      <div class="load-failed" role="alert">
        <p>{t("status.loadFailed")}</p>
        <button type="button" class="load-failed-retry" onclick={refresh}
          >{t("status.retry")}</button
        >
      </div>
    {:else if pending.length === 0 && submitted.length === 0}
      <p class="feedback-empty" role="status">{t("feedback.empty")}</p>
    {:else}
      {#if pending.length > 0}
        <h2 class="feedback-group-title" id="fb-pending">
          {t("feedback.groupPending", { n: pending.length })}
        </h2>
        <ul class="feedback-list" aria-labelledby="fb-pending">
          {#each sortedPending as campaign (campaign.feedbackId)}
            <li class="fb-card-wrapper">
              <button
                type="button"
                class="fb-card fb-card-muted fb-card-button"
                onclick={() => openForm(campaign)}
                aria-label={t("feedback.cardAria", { name: campaign.name })}
              >
                <header class="fb-card-head">
                  <div class="fb-card-titlewrap">
                    <h3 class="fb-card-title">{campaign.name}</h3>
                    <p class="fb-card-sub">
                      {campaign.description || campaign.code}
                    </p>
                  </div>
                  <span class="fb-badge fb-badge-pending"
                    >{t("feedback.badgePending")}</span
                  >
                </header>
                <section class="mark-section">
                  <span class="mark-label">{t("label.deadline")}</span>
                  <span class="fb-text">{fmtDate(campaign.endDate)}</span>
                </section>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
      {#if submitted.length > 0}
        <h2 class="feedback-group-title" id="fb-done">
          {t("feedback.groupDone", { n: submitted.length })}
        </h2>
        <ul class="feedback-list" aria-labelledby="fb-done">
          {#each sortedSubmitted as campaign (campaign.feedbackId)}
            <li class="fb-card-wrapper">
              <button
                type="button"
                class="fb-card fb-card-button"
                onclick={() => openForm(campaign, true)}
                aria-label={t("feedback.cardAriaDone", { name: campaign.name })}
              >
                <header class="fb-card-head">
                  <div class="fb-card-titlewrap">
                    <h3 class="fb-card-title">{campaign.name}</h3>
                    <p class="fb-card-sub">
                      {campaign.description || campaign.code}
                    </p>
                  </div>
                  <span class="fb-badge fb-badge-done"
                    >{t("feedback.badgeDone")}</span
                  >
                </header>
                <section class="mark-section">
                  <span class="mark-label">{t("label.deadline")}</span>
                  <span class="fb-text">{fmtDate(campaign.endDate)}</span>
                </section>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  </div>
</div>

{#if active && form}
  <FeedbackFormView
    userId={studentId}
    campaign={active}
    {form}
    readonly={viewing}
    onClose={closeForm}
    onDone={closeForm}
  />
{/if}
