// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import type {
  FeedbackCampaign,
  FeedbackField,
  FeedbackForm,
  FeedbackList,
  FeedbackPage,
} from "../../types/portal";

/** Empty favorite-teacher id on the FSP wire. */
export const NIL_TEACHER_ID = "00000000-0000-0000-0000-000000000000";

export interface RawFeedbackStatus {
  unDoneFeedbacks?: FeedbackCampaign[];
  feedbacks?: FeedbackCampaign[];
}

interface RawQuestion {
  questionId: string;
  content: string;
  order: number;
  type: string;
  answer1: string | null;
  answer2: string | null;
  answer3: string | null;
  answer4: string | null;
  answer5: string | null;
  answer6: string | null;
  answers: string[];
}

interface RawAnswerRow {
  id: string;
  objectName: string;
  objectId: string;
  forName: string | null;
  userChosen?: number;
  userComment?: string | null;
}

interface RawBlock {
  question: RawQuestion;
  answers: Array<RawAnswerRow | null>;
}

export interface RawFeedbackForm {
  userFeedbackResults: Array<{
    segmentOfQuestion: {
      segmentOfQuestionId: string;
      content: string;
      order: number;
    };
    groupQuestionsInForms: Array<{
      questionAndAnswers: RawBlock[];
    }>;
    note: string | null;
  }>;
  feedbackSubjects: Array<{ subjectName: string; subjectId: string }>;
  selectedFeedbackSubjects: Array<{ subjectName: string; subjectId: string }>;
  allTeachers: Array<{ id: string; name: string }>;
  favoriteTeacherId: string | null;
}

export function splitFeedbackStatus(status: RawFeedbackStatus): FeedbackList {
  const pending = status.unDoneFeedbacks ?? [];
  const pendingIds = new Set(pending.map((c) => c.feedbackId));
  const submitted = (status.feedbacks ?? []).filter(
    (c) => !pendingIds.has(c.feedbackId),
  );
  return { pending, submitted };
}

export function toFeedbackForm(raw: RawFeedbackForm): FeedbackForm {
  const pages = [...raw.userFeedbackResults]
    .sort((a, b) => a.segmentOfQuestion.order - b.segmentOfQuestion.order)
    .map((seg) => toPage(raw, seg));
  return { pages };
}

export function choicePayload(
  raw: RawFeedbackForm,
  userId: string,
  feedbackId: string,
  rowId: string,
  answerOrder: number,
) {
  const row = findRow(raw, rowId, "SINGLE_CHOICE");
  return {
    feedbackId,
    userId,
    questionId: row.questionId,
    objectId: row.objectId,
    answerOrder,
    id: rowId,
  };
}

export function commentPayload(
  raw: RawFeedbackForm,
  userId: string,
  feedbackId: string,
  rowId: string,
  answerComment: string,
) {
  const row = findRow(raw, rowId, "ANSWER_COMMENT");
  return {
    feedbackId,
    userId,
    questionId: row.questionId,
    objectId: row.objectId,
    answerComment,
    id: rowId,
  };
}

export function favoriteSubjectsPayload(
  raw: RawFeedbackForm,
  userId: string,
  feedbackId: string,
  subjectIds: string[],
) {
  const wanted = new Set(subjectIds);
  const favoriteSubjects = raw.feedbackSubjects.filter((s) =>
    wanted.has(s.subjectId),
  );
  if (favoriteSubjects.length !== wanted.size) {
    throw new Error("unknown favorite subject");
  }
  return { feedbackId, userId, favoriteSubjects };
}

export function favoriteTeacherPayload(
  raw: RawFeedbackForm,
  userId: string,
  feedbackId: string,
  teacherId: string,
  whyChooseThisTeacher: string,
) {
  if (!teacherId || teacherId === NIL_TEACHER_ID) {
    return {
      feedbackId,
      userId,
      favoriteTeacherId: NIL_TEACHER_ID,
      favoriteTeacherName: "",
      whyChooseThisTeacher,
    };
  }
  const teacher = raw.allTeachers.find((item) => item.id === teacherId);
  if (!teacher) throw new Error("unknown favorite teacher");
  return {
    feedbackId,
    userId,
    favoriteTeacherId: teacher.id,
    favoriteTeacherName: teacher.name,
    whyChooseThisTeacher,
  };
}

function toPage(
  raw: RawFeedbackForm,
  seg: RawFeedbackForm["userFeedbackResults"][number],
): FeedbackPage {
  const fields: FeedbackField[] = [];
  const blocks = seg.groupQuestionsInForms
    .flatMap((group) => group.questionAndAnswers)
    .sort((a, b) => a.question.order - b.question.order);
  for (const block of blocks) {
    const question = block.question;
    if (question.type === "SINGLE_CHOICE") {
      const options = choiceOptions(question);
      for (const row of answerRows(block.answers)) {
        fields.push({
          kind: "choice",
          id: row.id,
          prompt: question.content,
          caption: caption(row),
          labels: options.map((option) => option.label),
          orders: options.map((option) => option.order),
          value: row.userChosen && row.userChosen > 0 ? row.userChosen : null,
        });
      }
    } else if (question.type === "ANSWER_COMMENT") {
      for (const row of answerRows(block.answers)) {
        fields.push({
          kind: "comment",
          id: row.id,
          prompt: question.content,
          caption: caption(row),
          value: row.userComment ?? "",
        });
      }
    } else if (question.type === "FAVORITE_SUBJECT") {
      fields.push({
        kind: "subjects",
        prompt: question.content,
        options: raw.feedbackSubjects.map((s) => ({
          id: s.subjectId,
          name: s.subjectName,
        })),
        selectedIds: raw.selectedFeedbackSubjects.map((s) => s.subjectId),
      });
    } else if (question.type === "FAVORITE_TEACHER") {
      const id = raw.favoriteTeacherId;
      fields.push({
        kind: "teacher",
        prompt: question.content,
        options: raw.allTeachers.map((t) => ({ id: t.id, name: t.name })),
        teacherId: !id || id === NIL_TEACHER_ID ? "" : id,
        why: "",
      });
    }
  }
  return {
    id: seg.segmentOfQuestion.segmentOfQuestionId,
    title: seg.segmentOfQuestion.content,
    note: seg.note ?? "",
    fields,
  };
}

function answerRows(answers: Array<RawAnswerRow | null> | undefined) {
  return (answers ?? []).filter((row): row is RawAnswerRow => row != null);
}

function choiceOptions(
  question: RawQuestion,
): Array<{ label: string; order: number }> {
  const rated = [
    question.answer1,
    question.answer2,
    question.answer3,
    question.answer4,
    question.answer5,
  ];
  const options: Array<{ label: string; order: number }> = [];
  // Official form shows answer6 as a leading 0 and saves that click as 6.
  if (question.answer6) options.push({ label: "0", order: 6 });
  rated.forEach((label, index) => {
    if (label) options.push({ label, order: index + 1 });
  });
  if (options.length) return options;
  const fallback = (question.answers ?? [])
    .filter((label): label is string => !!label)
    .map((label, index) => ({
      label: index === 5 ? "0" : label,
      order: index + 1,
    }));
  const unused = fallback.find((option) => option.order === 6);
  return unused
    ? [unused, ...fallback.filter((option) => option.order !== 6)]
    : fallback;
}

function caption(row: RawAnswerRow): string {
  return [row.objectName, row.forName].filter(Boolean).join(" · ");
}

function findRow(
  raw: RawFeedbackForm,
  rowId: string,
  type: "SINGLE_CHOICE" | "ANSWER_COMMENT",
): { questionId: string; objectId: string } {
  for (const seg of raw.userFeedbackResults) {
    for (const group of seg.groupQuestionsInForms) {
      for (const block of group.questionAndAnswers) {
        if (block.question.type !== type) continue;
        for (const row of answerRows(block.answers)) {
          if (row.id === rowId) {
            return {
              questionId: block.question.questionId,
              objectId: row.objectId,
            };
          }
        }
      }
    }
  }
  throw new Error("unknown feedback row");
}
