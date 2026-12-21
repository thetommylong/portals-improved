// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import type {
  FeedbackChoiceField,
  FeedbackField,
  FeedbackForm,
  FeedbackPage,
} from "../../types/portal";

export type FeedbackFieldGroup =
  | { kind: "choices"; fields: FeedbackChoiceField[] }
  | { kind: "field"; field: FeedbackField };

function sameScale(a: FeedbackChoiceField, b: FeedbackChoiceField): boolean {
  return (
    a.prompt === b.prompt &&
    a.labels.length === b.labels.length &&
    a.orders.length === b.orders.length &&
    a.labels.every((label, index) => label === b.labels[index]) &&
    a.orders.every((order, index) => order === b.orders[index])
  );
}

export function groupFeedbackFields(
  fields: FeedbackField[],
): FeedbackFieldGroup[] {
  const groups: FeedbackFieldGroup[] = [];
  for (const field of fields) {
    const last = groups[groups.length - 1];
    if (
      field.kind === "choice" &&
      last?.kind === "choices" &&
      sameScale(last.fields[0], field)
    ) {
      last.fields.push(field);
      continue;
    }
    if (field.kind === "choice") {
      groups.push({ kind: "choices", fields: [field] });
    } else {
      groups.push({ kind: "field", field });
    }
  }
  return groups;
}

export function hydrateFeedback(form: FeedbackForm): {
  choices: Record<string, number>;
  comments: Record<string, string>;
  subjectIds: string[];
  teacherId: string;
  why: string;
} {
  const choices: Record<string, number> = {};
  const comments: Record<string, string> = {};
  let subjectIds: string[] = [];
  let teacherId = "";
  let why = "";
  for (const page of form.pages) {
    for (const field of page.fields) {
      if (field.kind === "choice" && field.value)
        choices[field.id] = field.value;
      if (field.kind === "comment") comments[field.id] = field.value;
      if (field.kind === "subjects") subjectIds = [...field.selectedIds];
      if (field.kind === "teacher") {
        teacherId = field.teacherId;
        why = field.why;
      }
    }
  }
  return { choices, comments, subjectIds, teacherId, why };
}

export function pageChoicesAnswered(
  page: FeedbackPage,
  choices: Record<string, number>,
): boolean {
  return page.fields.every(
    (field) => field.kind !== "choice" || !!choices[field.id],
  );
}

export function unansweredChoiceIds(
  pages: FeedbackPage[],
  choices: Record<string, number>,
): string[] {
  const ids: string[] = [];
  for (const page of pages) {
    for (const field of page.fields) {
      if (field.kind === "choice" && !choices[field.id]) ids.push(field.id);
    }
  }
  return ids;
}

export function sharedChoice(
  fields: FeedbackChoiceField[],
  choices: Record<string, number>,
): number | null {
  const first = choices[fields[0]?.id];
  if (!first) return null;
  return fields.every((field) => choices[field.id] === first) ? first : null;
}

const BULK_GAP_MS = 150;
const BULK_RETRIES = 3;
const BULK_RETRY_MS = 250;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function saveEach<T>(
  items: T[],
  save: (item: T) => Promise<void>,
  sleep: (ms: number) => Promise<void> = wait,
): Promise<T[]> {
  const failed: T[] = [];
  for (let index = 0; index < items.length; index++) {
    if (index > 0) await sleep(BULK_GAP_MS);
    let saved = false;
    for (let attempt = 0; attempt <= BULK_RETRIES; attempt++) {
      try {
        await save(items[index]);
        saved = true;
        break;
      } catch {
        if (attempt < BULK_RETRIES) await sleep(BULK_RETRY_MS * 2 ** attempt);
      }
    }
    if (!saved) failed.push(items[index]);
  }
  return failed;
}
