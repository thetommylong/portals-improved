<script lang="ts">
  // SPDX-License-Identifier: AGPL-3.0-only
  // Copyright (C) 2026 thetommylong

  import { tick, untrack } from "svelte";
  import { scale } from "svelte/transition";
  import { runtime } from "../../adapters/runtime.svelte";
  import type {
    FeedbackCampaign,
    FeedbackField,
    FeedbackForm,
  } from "../../types/portal";
  import { notify } from "../../notifications";
  import { t } from "../../i18n.svelte";
  import Icon from "../Icon.svelte";
  import { blockCancel, dismissBackdrop, modalDialog } from "./overlayFocus";
  import { scalePop } from "./popTransition";
  import { hydrateFeedback, unansweredChoiceIds } from "./feedbackForm";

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

  const canMutate = $derived(
    !readonly && runtime.adapter.features.supportsMutations,
  );
  const page = $derived(form.pages[pageIndex]);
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
      void showPage(pageWithGap).then(() => {
        document.getElementById(`fb-choice-${ids[0]}`)?.focus();
      });
      return;
    }
    document.getElementById(`fb-choice-${ids[0]}`)?.focus();
  }

  async function goNext(): Promise<void> {
    if (!page) return;
    if (readonly) {
      await showPage(pageIndex + 1);
      return;
    }
    const missing = missingIds([page]);
    if (missing.length > 0) {
      rejectMissing(missing);
      return;
    }
    await showPage(pageIndex + 1);
  }

  async function finish(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!lastPage) {
      await goNext();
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
          {#each page.fields as field (field.kind === "choice" || field.kind === "comment" ? field.id : field.kind)}
            {#if field.kind === "choice"}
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
                      {label}
                    </label>
                  {/each}
                </div>
              </fieldset>
            {:else if field.kind === "comment"}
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
            {:else if field.kind === "subjects"}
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
                      {subject.name}
                    </label>
                  {/each}
                </div>
              </fieldset>
            {:else if field.kind === "teacher"}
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
      {#if pageIndex > 0}
        <button
          class="btn-secondary"
          type="button"
          enterkeyhint="previous"
          onclick={() => showPage(pageIndex - 1)}
          disabled={submitting}>{t("feedback.back")}</button
        >
      {/if}
      <button
        class="btn-primary"
        type="submit"
        enterkeyhint={lastPage ? "done" : "next"}
        disabled={submitting}
        >{submitting
          ? t("feedback.submitting")
          : lastPage
            ? readonly
              ? t("feedback.close")
              : t("feedback.submit")
            : t("feedback.next")}</button
      >
      {#if !readonly}
        <button
          class="btn-secondary"
          type="button"
          onclick={onClose}
          disabled={submitting}>{t("feedback.cancel")}</button
        >
      {/if}
    </footer>
  </form>
</dialog>

<style>
  .fb-dialog:modal {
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
  }

  .fb-form {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  .fb-dialog-body {
    overflow-y: auto;
    overscroll-behavior: contain;
    max-height: calc(86vh - 130px);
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
  .fb-opt:focus-within,
  .fb-check:focus-within,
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

  .fb-answers,
  .fb-checks {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 10px;
  }

  .fb-opt,
  .fb-check {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: var(--hit-control);
    font-size: var(--font-label);
    color: var(--text);
    cursor: pointer;
  }

  .fb-opt:has(input:disabled),
  .fb-check:has(input:disabled) {
    cursor: default;
  }

  .fb-opt input,
  .fb-check input {
    accent-color: var(--accent);
  }

  .fb-select,
  .fb-textarea {
    width: 100%;
    margin-bottom: 8px;
    padding: 6px 8px;
    font-family: "Google Sans Flex", system-ui, sans-serif;
    font-size: var(--font-body);
    border: 1px solid var(--border-subtle);
    border-radius: 8px;
    background: var(--surface-base);
    color: var(--text);
  }

  .fb-textarea {
    resize: vertical;
    min-height: 36px;
  }

  .fb-error {
    margin: 0 0 8px;
    font-size: var(--font-body);
    color: var(--danger);
  }

  .fb-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 10px;
  }

  .btn-primary,
  .btn-secondary {
    flex: 1;
    padding: 8px 16px;
    border-radius: 8px;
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
</style>
