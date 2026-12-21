<script lang="ts">
  // SPDX-License-Identifier: AGPL-3.0-only
  // Copyright (C) 2026 thetommylong

  import { tick, untrack } from "svelte";
  import { scale } from "svelte/transition";
  import { runtime } from "../../adapters/runtime.svelte";
  import type {
    FeedbackCampaign,
    FeedbackChoiceField,
    FeedbackField,
    FeedbackForm,
  } from "../../types/portal";
  import { notify } from "../../notifications";
  import { t } from "../../i18n.svelte";
  import Icon from "../Icon.svelte";
  import { blockCancel, dismissBackdrop, modalDialog } from "./overlayFocus";
  import { scalePop } from "./popTransition";
  import {
    groupFeedbackFields,
    hydrateFeedback,
    pageChoicesAnswered,
    saveEach,
    sharedChoice,
    unansweredChoiceIds,
  } from "./feedbackForm";

  let {
    userId,
    campaign,
    form,
    readonly = false,
    onClose,
    onDone,
  }: {
    userId: string;
    campaign: FeedbackCampaign;
    form: FeedbackForm;
    readonly?: boolean;
    onClose: () => void;
    onDone: () => void;
  } = $props();

  const seed = untrack(() => hydrateFeedback(form));
  let choices = $state(seed.choices);
  let comments = $state(seed.comments);
  let savedComments = $state({ ...seed.comments });
  let subjectIds = $state(seed.subjectIds);
  let teacherId = $state(seed.teacherId);
  let why = $state(seed.why);
  let savedWhy = $state(seed.why);
  let savedTeacherId = $state(seed.teacherId);
  let pageIndex = $state(0);
  let submitting = $state(false);
  let formError = $state("");
  let pageHead = $state<HTMLElement>();
  let bodyEl = $state<HTMLElement>();
  let bulkOn = $state<Record<string, boolean>>({});
  let bulkQueue = Promise.resolve();

  const canMutate = $derived(
    !readonly && runtime.adapter.features.supportsMutations,
  );
  const page = $derived(form.pages[pageIndex]);
  const groups = $derived(page ? groupFeedbackFields(page.fields) : []);
  const lastPage = $derived(pageIndex >= form.pages.length - 1);

  function fieldTitle(field: FeedbackField): string {
    if (field.prompt) return field.prompt;
    if (field.kind === "subjects") return t("feedback.favoriteSubjects");
    if (field.kind === "teacher") return t("feedback.favoriteTeacher");
    return field.prompt;
  }

  async function showPage(next: number): Promise<void> {
    pageIndex = next;
    formError = "";
    await tick();
    bodyEl?.scrollTo(0, 0);
    pageHead?.focus();
  }

  function missingIds(pages = form.pages): string[] {
    return unansweredChoiceIds(pages, choices);
  }

  async function pickChoice(rowId: string, answerOrder: number): Promise<void> {
    if (readonly) return;
    const prev = choices[rowId];
    choices = { ...choices, [rowId]: answerOrder };
    if (formError) formError = "";
    if (!canMutate) return;
    try {
      await runtime.adapter.putFeedbackChoice(
        userId,
        campaign.feedbackId,
        rowId,
        answerOrder,
      );
    } catch {
      const next = { ...choices };
      if (prev) next[rowId] = prev;
      else delete next[rowId];
      choices = next;
      notify(t("toast.feedbackSendFailed"), "error");
    }
  }

  function toggleBulk(key: string): void {
    bulkOn = { ...bulkOn, [key]: !bulkOn[key] };
  }

  function pickBulk(fields: FeedbackChoiceField[], answerOrder: number): void {
    if (readonly) return;
    const previous: Record<string, number | undefined> = {};
    const next = { ...choices };
    for (const field of fields) {
      previous[field.id] = choices[field.id];
      next[field.id] = answerOrder;
    }
    choices = next;
    if (formError) formError = "";
    if (!canMutate) return;
    bulkQueue = bulkQueue
      .then(async () => {
        const failed = await saveEach(fields, (field) =>
          runtime.adapter
            .putFeedbackChoice(
              userId,
              campaign.feedbackId,
              field.id,
              answerOrder,
            )
            .then(() => undefined),
        );
        if (failed.length === 0) return;
        const restored = { ...choices };
        for (const field of failed) {
          if (choices[field.id] !== answerOrder) continue;
          const prev = previous[field.id];
          if (prev) restored[field.id] = prev;
          else delete restored[field.id];
        }
        choices = restored;
        notify(t("toast.feedbackSendFailed"), "error");
      })
      .catch(() => undefined);
  }

  async function focusChoice(id: string): Promise<void> {
    for (const item of form.pages) {
      for (const group of groupFeedbackFields(item.fields)) {
        if (
          group.kind === "choices" &&
          group.fields.some((field) => field.id === id) &&
          bulkOn[group.fields[0].id]
        ) {
          bulkOn = { ...bulkOn, [group.fields[0].id]: false };
          await tick();
        }
      }
    }
    document.getElementById(`fb-choice-${id}`)?.focus();
  }

  async function saveComment(rowId: string): Promise<void> {
    if (readonly) return;
    const value = comments[rowId] ?? "";
    if (value === (savedComments[rowId] ?? "") || !canMutate) return;
    try {
      await runtime.adapter.putFeedbackComment(
        userId,
        campaign.feedbackId,
        rowId,
        value,
      );
      savedComments = { ...savedComments, [rowId]: value };
    } catch {
      notify(t("toast.commentSaveFailed"), "error");
    }
  }

  async function saveSubjects(nextIds: string[]): Promise<void> {
    const prev = subjectIds;
    subjectIds = nextIds;
    if (!canMutate) return;
    try {
      await runtime.adapter.putFavoriteSubjects(
        userId,
        campaign.feedbackId,
        nextIds,
      );
    } catch {
      subjectIds = prev;
      notify(t("toast.feedbackSendFailed"), "error");
    }
  }

  function toggleSubject(subjectId: string, checked: boolean): void {
    if (readonly) return;
    const next = checked
      ? [...subjectIds, subjectId]
      : subjectIds.filter((id) => id !== subjectId);
    void saveSubjects(next);
  }

  async function saveTeacher(): Promise<void> {
    if (readonly || !canMutate) return;
    if (teacherId === savedTeacherId && why === savedWhy) return;
    try {
      await runtime.adapter.putFavoriteTeacher(
        userId,
        campaign.feedbackId,
        teacherId,
        why,
      );
      savedTeacherId = teacherId;
      savedWhy = why;
    } catch {
      notify(t("toast.feedbackSendFailed"), "error");
    }
  }

  async function flushDrafts(): Promise<void> {
    for (const item of form.pages) {
      for (const field of item.fields) {
        if (field.kind === "comment") await saveComment(field.id);
      }
    }
    await saveTeacher();
  }

  function rejectMissing(ids: string[]): void {
    formError = t("feedback.needAnswers");
    const pageWithGap = form.pages.findIndex((item) =>
      item.fields.some(
        (field) =>
          (field.kind === "choice" || field.kind === "comment") &&
          field.id === ids[0],
      ),
    );
    if (pageWithGap >= 0 && pageWithGap !== pageIndex) {
      void showPage(pageWithGap).then(() => focusChoice(ids[0]));
      return;
    }
    void focusChoice(ids[0]);
  }

  async function finish(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!lastPage) {
      await showPage(pageIndex + 1);
      return;
    }
    if (readonly) {
      onClose();
      return;
    }
    const missing = missingIds();
    if (missing.length > 0) {
      rejectMissing(missing);
      return;
    }
    if (submitting) return;
    submitting = true;
    formError = "";
    try {
      await flushDrafts();
      if (canMutate) {
        await runtime.adapter.finishFeedback(userId, campaign.feedbackId);
      }
      notify(t("toast.feedbackSent"), "success");
      onDone();
    } catch {
      notify(t("toast.feedbackSendFailed"), "error");
    } finally {
      submitting = false;
    }
  }
</script>

<dialog
  class="fb-dialog"
  aria-labelledby="fb-dialog-title"
  closedby="any"
  use:modalDialog
  onclick={dismissBackdrop(onClose)}
  oncancel={blockCancel(onClose)}
  transition:scale={scalePop()}
>
  <header class="fb-card-head fb-dialog-head">
    <div class="fb-card-titlewrap">
      <h2 class="fb-card-title" id="fb-dialog-title">{campaign.name}</h2>
      <p class="fb-card-sub">{campaign.description || campaign.code}</p>
    </div>
    <button
      type="button"
      class="fb-close-btn"
      aria-label={t("feedback.close")}
      onclick={onClose}
      disabled={submitting}
    >
      <Icon name="close" size={18} />
    </button>
  </header>

  <form
    class="fb-form"
    aria-labelledby="fb-dialog-title"
    novalidate
    onsubmit={finish}
  >
    <div class="fb-dialog-body" bind:this={bodyEl}>
      {#if page}
        <p class="fb-progress">
          {t("feedback.progress", {
            current: pageIndex + 1,
            total: form.pages.length,
          })}
        </p>
        <section class="fb-seg">
          <h3
            class="fb-seg-title"
            id="fb-page-title"
            tabindex="-1"
            bind:this={pageHead}
          >
            {page.title}
          </h3>
          {#if page.note}
            <p class="fb-note">{page.note}</p>
          {/if}
          {#each groups as group (group.kind === "choices" ? group.fields[0].id : group.field.kind === "comment" ? group.field.id : group.field.kind)}
            {#if group.kind === "choices" && group.fields.length === 1}
              {@const field = group.fields[0]}
              <fieldset class="fb-q-card">
                <legend class="fb-q-title">
                  {fieldTitle(field)}
                  {#if field.caption}
                    <span class="fb-row-cap">{field.caption}</span>
                  {/if}
                </legend>
                <div class="fb-answers">
                  {#each field.labels as label, li (field.orders[li])}
                    <label class="fb-opt">
                      <input
                        id={li === 0 ? `fb-choice-${field.id}` : undefined}
                        type="radio"
                        name={field.id}
                        value={field.orders[li]}
                        required={!readonly}
                        disabled={readonly}
                        checked={choices[field.id] === field.orders[li]}
                        onchange={() => pickChoice(field.id, field.orders[li])}
                      />
                      <span>{label}</span>
                    </label>
                  {/each}
                </div>
              </fieldset>
            {:else if group.kind === "choices"}
              {@const bulkKey = group.fields[0].id}
              <fieldset class="fb-q-card">
                <legend class="fb-q-title">
                  {fieldTitle(group.fields[0])}
                </legend>
                {#if !readonly}
                  <button
                    type="button"
                    class="fb-bulk"
                    aria-pressed={!!bulkOn[bulkKey]}
                    aria-label={t("feedback.bulkAria", {
                      prompt: fieldTitle(group.fields[0]),
                    })}
                    onclick={() => toggleBulk(bulkKey)}
                  >
                    {t("feedback.bulk")}
                  </button>
                {/if}
                {#if bulkOn[bulkKey]}
                  {@const lead = group.fields[0]}
                  {@const selected = sharedChoice(group.fields, choices)}
                  <p class="fb-row-cap">
                    {t("feedback.bulkRows", { n: group.fields.length })}
                  </p>
                  <div class="fb-answers">
                    {#each lead.labels as label, li (lead.orders[li])}
                      <label class="fb-opt">
                        <input
                          id={li === 0 ? `fb-choice-${lead.id}` : undefined}
                          type="radio"
                          name={`bulk-${bulkKey}`}
                          value={lead.orders[li]}
                          required={!readonly}
                          disabled={readonly}
                          checked={selected === lead.orders[li]}
                          onchange={() =>
                            pickBulk(group.fields, lead.orders[li])}
                        />
                        <span>{label}</span>
                      </label>
                    {/each}
                  </div>
                {:else}
                  {#each group.fields as field (field.id)}
                    <div class="fb-rate-row">
                      {#if field.caption}
                        <p class="fb-row-cap">{field.caption}</p>
                      {/if}
                      <div class="fb-answers">
                        {#each field.labels as label, li (field.orders[li])}
                          <label class="fb-opt">
                            <input
                              id={li === 0
                                ? `fb-choice-${field.id}`
                                : undefined}
                              type="radio"
                              name={field.id}
                              value={field.orders[li]}
                              required={!readonly}
                              disabled={readonly}
                              checked={choices[field.id] === field.orders[li]}
                              onchange={() =>
                                pickChoice(field.id, field.orders[li])}
                            />
                            <span>{label}</span>
                          </label>
                        {/each}
                      </div>
                    </div>
                  {/each}
                {/if}
              </fieldset>
            {:else if group.field.kind === "comment"}
              {@const field = group.field}
              <div class="fb-q-card">
                <label class="fb-label" for={`fb-comment-${field.id}`}>
                  {fieldTitle(field)}
                  {#if field.caption}
                    <span class="fb-row-cap">{field.caption}</span>
                  {/if}
                </label>
                <textarea
                  id={`fb-comment-${field.id}`}
                  class="fb-textarea"
                  name={field.id}
                  rows="2"
                  {readonly}
                  bind:value={comments[field.id]}
                  onblur={() => saveComment(field.id)}></textarea>
              </div>
            {:else if group.kind === "field" && group.field.kind === "subjects"}
              {@const field = group.field}
              <fieldset class="fb-q-card">
                <legend class="fb-q-title">{fieldTitle(field)}</legend>
                <div class="fb-checks">
                  {#each field.options as subject (subject.id)}
                    <label class="fb-check">
                      <input
                        type="checkbox"
                        name="favoriteSubjects"
                        value={subject.id}
                        checked={subjectIds.includes(subject.id)}
                        disabled={readonly}
                        onchange={(e) =>
                          toggleSubject(subject.id, e.currentTarget.checked)}
                      />
                      <span class="fb-check-box" aria-hidden="true">
                        {#if subjectIds.includes(subject.id)}
                          <Icon name="check" size={16} />
                        {/if}
                      </span>
                      <span>{subject.name}</span>
                    </label>
                  {/each}
                </div>
              </fieldset>
            {:else if group.kind === "field" && group.field.kind === "teacher"}
              {@const field = group.field}
              <div class="fb-q-card">
                <label class="fb-label" for="fb-fav-teacher"
                  >{fieldTitle(field)}</label
                >
                <select
                  id="fb-fav-teacher"
                  class="fb-select"
                  name="favoriteTeacherId"
                  bind:value={teacherId}
                  disabled={readonly}
                  onchange={() => saveTeacher()}
                >
                  <option value="">{t("feedback.favoriteNone")}</option>
                  {#each field.options as teacher (teacher.id)}
                    <option value={teacher.id}>{teacher.name}</option>
                  {/each}
                </select>
                {#if !readonly || why}
                  <label class="fb-label" for="fb-why-teacher"
                    >{t("feedback.whyTeacher")}</label
                  >
                  <textarea
                    id="fb-why-teacher"
                    class="fb-textarea"
                    name="whyChooseThisTeacher"
                    rows="2"
                    {readonly}
                    bind:value={why}
                    onblur={() => saveTeacher()}></textarea>
                {/if}
              </div>
            {/if}
          {/each}
        </section>
      {/if}
      {#if formError}
        <p class="fb-error" role="alert">{formError}</p>
      {/if}
    </div>
    <footer class="fb-actions">
      <div class="fb-pager">
        <button
          class="fb-page-btn"
          type="button"
          aria-label={t("feedback.back")}
          enterkeyhint="previous"
          disabled={pageIndex === 0 || submitting}
          onclick={() => showPage(pageIndex - 1)}
        >
          <Icon name="arrow_upward" size={20} class="fb-arrow-prev" />
        </button>
        <nav class="fb-pages" aria-label={t("feedback.pages")}>
          <ol>
            {#each form.pages as item, i (item.id)}
              {@const answered = pageChoicesAnswered(item, choices)}
              <li>
                <button
                  class="fb-dot"
                  class:answered
                  type="button"
                  aria-current={i === pageIndex ? "step" : undefined}
                  aria-label={answered
                    ? t("feedback.pageDone", { n: i + 1 })
                    : t("feedback.page", { n: i + 1 })}
                  disabled={submitting}
                  onclick={() => showPage(i)}
                ></button>
              </li>
            {/each}
          </ol>
        </nav>
        <button
          class="fb-page-btn"
          type="button"
          aria-label={t("feedback.next")}
          enterkeyhint="next"
          disabled={lastPage || submitting}
          onclick={() => showPage(pageIndex + 1)}
        >
          <Icon name="arrow_upward" size={20} class="fb-arrow-next" />
        </button>
      </div>
      {#if lastPage || !readonly}
        <div class="fb-commit">
          {#if lastPage}
            <button
              class="btn-primary"
              type="submit"
              enterkeyhint="done"
              disabled={submitting}
              >{submitting
                ? t("feedback.submitting")
                : readonly
                  ? t("feedback.close")
                  : t("feedback.submit")}</button
            >
          {/if}
          {#if !readonly}
            <button
              class="btn-secondary"
              type="button"
              onclick={onClose}
              disabled={submitting}>{t("feedback.cancel")}</button
            >
          {/if}
        </div>
      {/if}
    </footer>
  </form>
</dialog>

<style>
  .fb-dialog:modal {
    display: flex;
    flex-direction: column;
    container-type: inline-size;
    border: none;
    border-radius: 12px;
    padding: 14px 16px;
    margin: auto;
    width: min(760px, 94vw);
    max-width: min(760px, 94vw);
    max-height: 86vh;
    overflow: hidden;
    overscroll-behavior: contain;
    background: var(--base);
    color: var(--text);
    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.35);
  }

  .fb-dialog::backdrop {
    background: rgba(0, 0, 0, 0.5);
    overflow: hidden;
    overscroll-behavior: contain;
  }

  .fb-dialog-head {
    margin-bottom: 10px;
    flex-shrink: 0;
  }

  .fb-form {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
  }

  .fb-dialog-body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .fb-close-btn {
    display: inline-grid;
    place-items: center;
    width: var(--hit-close);
    height: var(--hit-close);
    padding: 0;
    background: none;
    border: none;
    border-radius: 8px;
    cursor: pointer;
    color: inherit;
  }

  .fb-close-btn > :global(.fsp-icon) {
    display: block;
    translate: 0 -0.5px;
  }

  .fb-close-btn:focus-visible,
  .fb-bulk:focus-visible,
  .fb-page-btn:focus-visible,
  .fb-dot:focus-visible,
  .fb-opt:has(input:focus-visible),
  .fb-check:has(input:focus-visible),
  .btn-primary:focus-visible,
  .btn-secondary:focus-visible,
  .fb-select:focus-visible,
  .fb-textarea:focus-visible,
  .fb-seg-title:focus-visible {
    outline: 2px solid var(--accent-strong);
    outline-offset: 1px;
  }

  .fb-progress {
    margin: 0 0 6px;
    font-size: var(--font-meta);
    color: var(--text-secondary);
  }

  .fb-seg {
    margin-bottom: 16px;
  }

  .fb-seg-title {
    margin: 0 0 6px;
    font-size: var(--font-body);
    font-weight: 700;
    color: var(--text);
  }

  .fb-note {
    margin: 0 0 10px;
    font-size: var(--font-label);
    color: var(--text-secondary);
  }

  .fb-q-card {
    margin: 0 0 12px;
    padding: 0 0 12px;
    border: none;
    border-bottom: 1px solid var(--border-subtle);
    min-inline-size: 0;
  }

  .fb-q-title,
  .fb-label {
    display: block;
    margin: 0 0 6px;
    padding: 0;
    font-size: var(--font-body);
    font-weight: 600;
    color: var(--text);
  }

  .fb-row-cap {
    display: block;
    margin-top: 2px;
    font-size: var(--font-label);
    font-weight: 500;
    color: var(--text-secondary);
  }

  .fb-bulk {
    display: inline-flex;
    align-items: center;
    min-height: var(--hit-control);
    margin: 0 0 6px;
    padding: 0;
    border: none;
    background: none;
    color: var(--text-secondary);
    font: inherit;
    font-size: var(--font-label);
    font-weight: 600;
    cursor: pointer;
  }

  .fb-bulk[aria-pressed="true"] {
    color: var(--accent-strong);
  }

  .fb-rate-row + .fb-rate-row {
    margin-top: 10px;
  }

  .fb-rate-row .fb-row-cap {
    margin: 8px 0 6px;
  }

  .fb-answers {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .fb-checks {
    display: grid;
    grid-template-columns: 1fr;
    gap: 8px;
  }

  @container (min-width: 32rem) {
    .fb-checks {
      grid-template-columns: 1fr 1fr;
    }
  }

  .fb-opt,
  .fb-check {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: var(--hit-control);
    font-size: var(--font-body);
    color: var(--text);
    cursor: pointer;
  }

  .fb-opt {
    justify-content: center;
    min-width: var(--hit-control);
    padding: 0 12px;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-control, 8px);
    background: var(--surface-raised);
    font-weight: 600;
  }

  .fb-opt:has(input:checked) {
    background: var(--accent-strong);
    border-color: var(--accent-strong);
    color: var(--base);
    font-weight: 700;
  }

  .fb-check {
    width: 100%;
    padding: 6px 10px;
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-control, 8px);
    background: var(--surface-raised);
  }

  .fb-check:has(input:checked) {
    border-color: var(--accent-strong);
  }

  .fb-check-box {
    display: inline-grid;
    place-items: center;
    width: 22px;
    height: 22px;
    flex: none;
    border: 1px solid var(--border-strong);
    border-radius: 6px;
    color: var(--base);
    background: var(--surface-base);
  }

  .fb-check:has(input:checked) .fb-check-box {
    background: var(--accent-strong);
    border-color: var(--accent-strong);
  }

  .fb-opt:has(input:disabled),
  .fb-check:has(input:disabled) {
    cursor: default;
  }

  .fb-opt input,
  .fb-check input {
    position: absolute;
    clip-path: inset(50%);
    overflow: hidden;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    border: 0;
    white-space: nowrap;
  }

  .fb-select,
  .fb-textarea {
    width: 100%;
    margin-bottom: 8px;
    padding: 8px 10px;
    min-height: var(--hit-control);
    font-family: "Google Sans Flex", system-ui, sans-serif;
    font-size: var(--font-body);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-control, 8px);
    background: var(--surface-base);
    color: var(--text);
  }

  .fb-textarea {
    resize: vertical;
    min-height: 72px;
  }

  .fb-error {
    margin: 0 0 8px;
    font-size: var(--font-body);
    color: var(--danger);
  }

  .fb-actions {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 10px;
    flex-shrink: 0;
  }

  .fb-pager {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }

  .fb-page-btn {
    display: inline-grid;
    place-items: center;
    width: var(--hit-control);
    height: var(--hit-control);
    padding: 0;
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-control, 8px);
    background: var(--surface-raised);
    color: var(--text);
    cursor: pointer;
  }

  .fb-page-btn:disabled,
  .fb-dot:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .fb-page-btn :global(.fb-arrow-prev) {
    rotate: -90deg;
  }

  .fb-page-btn :global(.fb-arrow-next) {
    rotate: 90deg;
  }

  .fb-pages ol {
    display: flex;
    align-items: center;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .fb-dot {
    display: block;
    width: var(--hit-dot);
    height: var(--hit-dot);
    padding: 0;
    border: 2px solid var(--text-secondary);
    border-radius: 50%;
    background: transparent;
    cursor: pointer;
  }

  .fb-dot.answered {
    background: var(--text-secondary);
  }

  .fb-dot[aria-current="step"] {
    border-color: var(--accent-strong);
    box-shadow: inset 0 0 0 2px var(--base);
  }

  .fb-dot.answered[aria-current="step"] {
    background: var(--accent-strong);
    border-color: var(--accent-strong);
  }

  .fb-commit {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .btn-primary,
  .btn-secondary {
    flex: 1;
    min-height: var(--hit-control);
    padding: 8px 16px;
    border-radius: var(--radius-control, 8px);
    font-size: var(--font-body);
    font-weight: 500;
    cursor: pointer;
  }

  .btn-primary {
    background: var(--accent-strong);
    color: var(--base);
    border: none;
  }

  .btn-primary:disabled,
  .btn-secondary:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .btn-secondary {
    background: var(--surface-base);
    color: var(--text);
    border: 1px solid var(--border-subtle);
  }

  @media (max-width: 768px) {
    .fb-dialog:modal {
      width: 100vw;
      max-width: 100vw;
      height: 100dvh;
      max-height: 100dvh;
      margin: 0;
      border-radius: 0;
      padding: max(12px, env(safe-area-inset-top)) 12px
        max(12px, env(safe-area-inset-bottom));
    }
  }

  @media (pointer: coarse) {
    .fb-select,
    .fb-textarea {
      font-size: 16px;
    }
  }
</style>
