// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import { describe, expect, it } from "vitest";
import type { FeedbackCampaign } from "../../types/portal";
import {
  NIL_TEACHER_ID,
  choicePayload,
  commentPayload,
  favoriteSubjectsPayload,
  favoriteTeacherPayload,
  splitFeedbackStatus,
  toFeedbackForm,
  type RawFeedbackForm,
} from "./fsp-feedback";

function campaign(id: string, name: string): FeedbackCampaign {
  return {
    feedbackId: id,
    name,
    code: id,
    startDate: "",
    endDate: "",
    description: "",
    isGPA: true,
    is2024: true,
    termId: "t",
    formId: "f",
  };
}

const raw: RawFeedbackForm = {
  userFeedbackResults: [
    {
      segmentOfQuestion: {
        segmentOfQuestionId: "s2",
        content: "Teaching",
        order: 2,
      },
      groupQuestionsInForms: [
        {
          questionAndAnswers: [
            {
              question: {
                questionId: "q-teach",
                content: "Prepared",
                order: 1,
                type: "SINGLE_CHOICE",
                answer1: "1",
                answer2: "2",
                answer3: "3",
                answer4: "4",
                answer5: "5",
                answer6: null,
                answers: ["1", "2", "3", "4", "5"],
              },
              answers: [
                {
                  id: "r-teach",
                  objectName: "10A--Subject A",
                  objectId: "sub-1",
                  forName: "Teacher A",
                  userChosen: 0,
                },
              ],
            },
          ],
        },
      ],
      note: "Rate 1 to 5",
    },
    {
      segmentOfQuestion: {
        segmentOfQuestionId: "s1",
        content: "Homeroom",
        order: 1,
      },
      groupQuestionsInForms: [
        {
          questionAndAnswers: [
            {
              question: {
                questionId: "q-home",
                content: "Care",
                order: 1,
                type: "SINGLE_CHOICE",
                answer1: "1",
                answer2: "2",
                answer3: "3",
                answer4: "4",
                answer5: "5",
                answer6: null,
                answers: ["1", "2", "3", "4", "5"],
              },
              answers: [
                {
                  id: "r-home",
                  objectName: "10A",
                  objectId: "class-1",
                  forName: "Homeroom",
                  userChosen: 4,
                },
              ],
            },
            {
              question: {
                questionId: "q-wish",
                content: "Wish",
                order: 2,
                type: "ANSWER_COMMENT",
                answer1: null,
                answer2: null,
                answer3: null,
                answer4: null,
                answer5: null,
                answer6: null,
                answers: [],
              },
              answers: [
                {
                  id: "c-home",
                  objectName: "10A",
                  objectId: "class-1",
                  forName: "Homeroom",
                  userComment: null,
                },
              ],
            },
          ],
        },
      ],
      note: null,
    },
    {
      segmentOfQuestion: {
        segmentOfQuestionId: "s6",
        content: "Favorites",
        order: 6,
      },
      groupQuestionsInForms: [
        {
          questionAndAnswers: [
            {
              question: {
                questionId: "q-sub",
                content: "",
                order: 6,
                type: "FAVORITE_SUBJECT",
                answer1: null,
                answer2: null,
                answer3: null,
                answer4: null,
                answer5: null,
                answer6: null,
                answers: [],
              },
              answers: [null],
            },
            {
              question: {
                questionId: "q-tea",
                content: "",
                order: 7,
                type: "FAVORITE_TEACHER",
                answer1: null,
                answer2: null,
                answer3: null,
                answer4: null,
                answer5: null,
                answer6: null,
                answers: [],
              },
              answers: [null],
            },
          ],
        },
      ],
      note: null,
    },
  ],
  feedbackSubjects: [
    { subjectName: "Subject A", subjectId: "sub-1" },
    { subjectName: "Subject B", subjectId: "sub-2" },
  ],
  selectedFeedbackSubjects: [],
  allTeachers: [{ id: "tea-1", name: "Teacher A (Subject A)" }],
  favoriteTeacherId: NIL_TEACHER_ID,
};

describe("splitFeedbackStatus", () => {
  it("keeps an unfinished campaign out of the submitted list", () => {
    const open = campaign("a", "Open");
    const done = campaign("b", "Done");
    expect(
      splitFeedbackStatus({
        unDoneFeedbacks: [open],
        feedbacks: [open, done],
      }),
    ).toEqual({ pending: [open], submitted: [done] });
  });
});

describe("toFeedbackForm", () => {
  it("pages the form and turns teacher rows into ratings", () => {
    const form = toFeedbackForm(raw);
    expect(form.pages.map((page) => page.title)).toEqual([
      "Homeroom",
      "Teaching",
      "Favorites",
    ]);
    expect(form.pages[0].fields.map((field) => field.kind)).toEqual([
      "choice",
      "comment",
    ]);
    expect(form.pages[1].fields).toEqual([
      {
        kind: "choice",
        id: "r-teach",
        prompt: "Prepared",
        caption: "10A--Subject A · Teacher A",
        labels: ["1", "2", "3", "4", "5"],
        orders: [1, 2, 3, 4, 5],
        value: null,
      },
    ]);
    expect(form.pages[0].fields[0]).toMatchObject({
      kind: "choice",
      value: 4,
    });
    expect(form.pages[2].fields.map((field) => field.kind)).toEqual([
      "subjects",
      "teacher",
    ]);
    expect(form.pages[2].fields[1]).toMatchObject({
      kind: "teacher",
      teacherId: "",
      why: "",
    });
  });

  it("shows answer6 as a leading 0 and keeps the saved order", () => {
    const form = toFeedbackForm({
      ...raw,
      userFeedbackResults: [
        {
          segmentOfQuestion: {
            segmentOfQuestionId: "s5",
            content: "Services",
            order: 5,
          },
          groupQuestionsInForms: [
            {
              questionAndAnswers: [
                {
                  question: {
                    questionId: "q-svc",
                    content: "Canteen",
                    order: 1,
                    type: "SINGLE_CHOICE",
                    answer1: "1",
                    answer2: "2",
                    answer3: "3",
                    answer4: "4",
                    answer5: "5",
                    answer6: "6",
                    answers: ["1", "2", "3", "4", "5", "6"],
                  },
                  answers: [
                    {
                      id: "r-svc",
                      objectName: "Canteen",
                      objectId: "svc-1",
                      forName: null,
                      userChosen: 6,
                    },
                  ],
                },
              ],
            },
          ],
          note: "0 to 5",
        },
      ],
    });
    expect(form.pages[0].fields[0]).toMatchObject({
      labels: ["0", "1", "2", "3", "4", "5"],
      orders: [6, 1, 2, 3, 4, 5],
      value: 6,
    });
  });
});

describe("feedback payloads", () => {
  it("maps a row id back to the FSP choice and comment bodies", () => {
    expect(choicePayload(raw, "u", "f", "r-teach", 5)).toEqual({
      feedbackId: "f",
      userId: "u",
      questionId: "q-teach",
      objectId: "sub-1",
      answerOrder: 5,
      id: "r-teach",
    });
    expect(commentPayload(raw, "u", "f", "c-home", "ok")).toEqual({
      feedbackId: "f",
      userId: "u",
      questionId: "q-wish",
      objectId: "class-1",
      answerComment: "ok",
      id: "c-home",
    });
  });

  it("maps subject ids and clears an empty teacher with the nil id", () => {
    expect(favoriteSubjectsPayload(raw, "u", "f", ["sub-2"])).toEqual({
      feedbackId: "f",
      userId: "u",
      favoriteSubjects: [{ subjectName: "Subject B", subjectId: "sub-2" }],
    });
    expect(favoriteTeacherPayload(raw, "u", "f", "", "because")).toEqual({
      feedbackId: "f",
      userId: "u",
      favoriteTeacherId: NIL_TEACHER_ID,
      favoriteTeacherName: "",
      whyChooseThisTeacher: "because",
    });
    expect(favoriteTeacherPayload(raw, "u", "f", "tea-1", "")).toMatchObject({
      favoriteTeacherId: "tea-1",
      favoriteTeacherName: "Teacher A (Subject A)",
    });
  });
});
