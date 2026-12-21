// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import type { FeedbackForm, FeedbackPage } from "../../types/portal";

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
