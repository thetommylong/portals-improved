// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import { describe, expect, it } from "vitest";
import type { FeedbackChoiceField, FeedbackForm } from "../../types/portal";
import {
  groupFeedbackFields,
  hydrateFeedback,
  pageChoicesAnswered,
  unansweredChoiceIds,
} from "./feedbackForm";

const form: FeedbackForm = {
  pages: [
    {
      id: "p1",
      title: "Homeroom",
      note: "",
      fields: [
        {
          kind: "choice",
          id: "r1",
          prompt: "Care",
          caption: "10A",
          labels: ["1", "2", "3", "4", "5"],
          orders: [1, 2, 3, 4, 5],
          value: null,
        },
        {
          kind: "comment",
          id: "c1",
          prompt: "Wish",
          caption: "",
          value: "",
        },
      ],
    },
    {
      id: "p2",
      title: "Favorites",
      note: "",
      fields: [
        {
          kind: "subjects",
          prompt: "",
          options: [{ id: "sub-1", name: "Subject A" }],
          selectedIds: ["sub-1"],
        },
        {
          kind: "teacher",
          prompt: "",
          options: [{ id: "tea-1", name: "Teacher A" }],
          teacherId: "",
          why: "",
        },
      ],
    },
  ],
};

describe("feedback form helpers", () => {
  it("hydrates saved answers and leaves blank ratings unanswered", () => {
    expect(hydrateFeedback(form)).toEqual({
      choices: {},
      comments: { c1: "" },
      subjectIds: ["sub-1"],
      teacherId: "",
      why: "",
    });
    expect(unansweredChoiceIds(form.pages, {})).toEqual(["r1"]);
    expect(unansweredChoiceIds(form.pages, { r1: 5 })).toEqual([]);
  });

  it("marks a page answered only when every scale question has a choice", () => {
    expect(pageChoicesAnswered(form.pages[0], {})).toBe(false);
    expect(pageChoicesAnswered(form.pages[0], { r1: 6 })).toBe(true);
    expect(pageChoicesAnswered(form.pages[1], {})).toBe(true);
  });

  it("groups consecutive ratings that share a prompt and scale", () => {
    const rating = (
      id: string,
      prompt: string,
      caption: string,
    ): FeedbackChoiceField => ({
      kind: "choice",
      id,
      prompt,
      caption,
      labels: ["1", "2", "3", "4", "5"],
      orders: [1, 2, 3, 4, 5],
      value: null,
    });
    const groups = groupFeedbackFields([
      rating("r-a", "Prepared", "Subject A · Teacher A"),
      rating("r-b", "Prepared", "Subject A · Teacher B"),
      rating("r-c", "Clear", "Subject B · Teacher A"),
      form.pages[0].fields[1],
      rating("r-d", "Care", "10A"),
    ]);
    expect(groups.map((group) => group.kind)).toEqual([
      "choices",
      "choices",
      "field",
      "choices",
    ]);
    expect(groups[0]).toMatchObject({
      kind: "choices",
      fields: [{ id: "r-a" }, { id: "r-b" }],
    });
    expect(groups[1]).toMatchObject({
      kind: "choices",
      fields: [{ id: "r-c" }],
    });
    expect(groups[3]).toMatchObject({
      kind: "choices",
      fields: [{ id: "r-d" }],
    });
  });
});
