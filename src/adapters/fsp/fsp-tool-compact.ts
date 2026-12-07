// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import type {
  Course,
  DisciplineRuleStudent,
  EventStudent,
  Homework,
  MarkCommon,
  Notification,
  NotificationsResult,
  Reward,
  RewardStudent,
  ScheduleEntry,
  Student,
  StudentHomeWork,
  TimeSlot,
  User,
} from "../../types/portal";

/** Audit / redundant keys dropped from every unhandled tool payload. */
const JUNK_KEYS = new Set([
  "createdDate",
  "updatedDate",
  "logs",
  "campusId1",
  "campusId2",
  "isMultiCampus",
]);

/** Recursively drop junk keys. Never mutates `value`. */
export function stripJunkFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripJunkFields);
  if (value === null || typeof value !== "object") return value;

  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (JUNK_KEYS.has(key)) continue;
    out[key] = stripJunkFields(child);
  }
  return out;
}

/** Fields the model needs for schedule Q&A — drops URLs, UUIDs, long plan text. */
export interface CompactScheduleEntry {
  date: string;
  start: string;
  end: string;
  subject: string;
  room: string;
  lecturer: string;
  className: string;
  slot: number;
  status: ScheduleEntry["status"];
  hasAbsenceRequest: boolean;
  absenceRequestReason: string | null;
}

export interface CompactTimeSlot {
  slot: number;
  label: string;
  start: string;
  end: string;
}

export interface CompactMark {
  courseId: string;
  subjectName: string;
  lecturerName: string | null;
  averageMark: string;
  commentGK: string;
  comment: string | null;
}

export interface CompactEvent {
  eventId: string;
  eventCode: string;
  eventNameEnglish: string;
  startDate: string;
  endDate: string;
  location: string;
  organization: string;
  numberOfSlots: number;
  title: string;
}

export interface CompactStudentHomeWork {
  homeworkTitle: string;
  subjectName: string;
  className: string;
  fromDateTime: string;
  expiredDateTime: string;
  isDone: boolean;
  mark: number | null;
  teacherComment: string;
}

export interface CompactHomework {
  title: string;
  subjectName: string;
  description: string;
  startDate: string;
  endDate: string;
  isDone: boolean;
}

export interface CompactNotification {
  notificationId: string;
  title: string;
  content: string;
  isRead: boolean;
  fromUserId: string;
  createdDate: string;
}

export interface CompactStudent {
  studentId: string;
  rollNumber: string;
  fullName: string;
  email: string;
  phoneNumber: string | null;
  gender: boolean;
  dateOfBirth: string;
  campusId: string;
  currentStatus: boolean;
}

export interface CompactUser {
  id: string;
  name: string;
  userName: string;
  rollNumber: string;
  email: string;
  phoneNumber: string | null;
  campusId: string;
  isActive: boolean;
  gender: boolean;
}

export interface CompactDisciplineRuleStudent {
  disciplineRuleId: string;
  description: string;
  date: string;
  academic: string;
  disciplineLevelId: string;
}

export interface CompactRewardStudent {
  rewardId: string;
  date: string | null;
  academic: string;
  description: string;
  descriptionEnglish: string | null;
  decisionCode: string | null;
}

export interface CompactReward {
  code: string;
  title: string;
  nameEnglish: string;
  description: string;
  decisionCode: string;
  date: string;
  organization: string;
  isShowMark: boolean;
}

function isScheduleEntry(value: unknown): value is ScheduleEntry {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as ScheduleEntry).startDateTime === "string" &&
    typeof (value as ScheduleEntry).subjectName === "string"
  );
}

function isTimeSlot(value: unknown): value is TimeSlot {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as TimeSlot).slot === "number" &&
    typeof (value as TimeSlot).slotLabel === "string"
  );
}

function isMarkLike(value: unknown): value is MarkCommon | Course {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as MarkCommon).courseId === "string" &&
    typeof (value as MarkCommon).subjectName === "string" &&
    typeof (value as MarkCommon).averageMark === "string"
  );
}

function isEventStudent(value: unknown): value is EventStudent {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as EventStudent).event === "object" &&
    (value as EventStudent).event !== null &&
    typeof (value as EventStudent).event.eventId === "string"
  );
}

function isStudentHomeWork(value: unknown): value is StudentHomeWork {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as StudentHomeWork).homeworkTitle === "string" &&
    typeof (value as StudentHomeWork).fromDateTime === "string"
  );
}

function isHomework(value: unknown): value is Homework {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as Homework).title === "string" &&
    typeof (value as Homework).homeWorkId === "string"
  );
}

function isNotification(value: unknown): value is Notification {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as Notification).notificationId === "string" &&
    typeof (value as Notification).title === "string"
  );
}

function isNotificationsResult(value: unknown): value is NotificationsResult {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as NotificationsResult).numberOfUnreadNotifications ===
      "number" &&
    Array.isArray((value as NotificationsResult).notifications)
  );
}

function isStudent(value: unknown): value is Student {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as Student).studentId === "string" &&
    typeof (value as Student).fullName === "string"
  );
}

function isUser(value: unknown): value is User {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as User).id === "string" &&
    typeof (value as User).userName === "string" &&
    typeof (value as User).email === "string"
  );
}

function isDisciplineRuleStudent(
  value: unknown,
): value is DisciplineRuleStudent {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as DisciplineRuleStudent).disciplineRuleId === "string" &&
    typeof (value as DisciplineRuleStudent).disciplineRuleStudentId === "string"
  );
}

function isRewardStudent(value: unknown): value is RewardStudent {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as RewardStudent).rewardStudentId === "string" &&
    typeof (value as RewardStudent).rewardId === "string"
  );
}

function isReward(value: unknown): value is Reward {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as Reward).rewardId === "string" &&
    typeof (value as Reward).code === "string" &&
    typeof (value as Reward).title === "string"
  );
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function compactScheduleEntry(
  entry: ScheduleEntry,
): CompactScheduleEntry {
  return {
    date: entry.date,
    start: entry.startDateTime,
    end: entry.endDateTime,
    subject: entry.subjectName,
    room: entry.roomNo,
    lecturer: entry.lecturerName,
    className: entry.className,
    slot: entry.slotNo,
    status: entry.status,
    hasAbsenceRequest: entry.hasAbsenceRequest,
    absenceRequestReason: entry.absenceRequestReason,
  };
}

export function compactTimeSlot(slot: TimeSlot): CompactTimeSlot {
  return {
    slot: slot.slot,
    label: slot.slotLabel,
    start: `${pad2(slot.startHour)}:${pad2(slot.startMinute)}`,
    end: `${pad2(slot.endHour)}:${pad2(slot.endMinute)}`,
  };
}

export function compactMark(mark: MarkCommon | Course): CompactMark {
  return {
    courseId: mark.courseId,
    subjectName: mark.subjectName,
    lecturerName: mark.lecturerName,
    averageMark: mark.averageMark,
    commentGK: mark.commentGK,
    comment: mark.comment,
  };
}

export function compactEventStudent(row: EventStudent): CompactEvent {
  const { event } = row;
  return {
    eventId: event.eventId,
    eventCode: event.eventCode,
    eventNameEnglish: event.eventNameEnglish,
    startDate: event.startDate,
    endDate: event.endDate,
    location: event.location,
    organization: event.organization,
    numberOfSlots: event.numberOfSlots,
    title: event.title,
  };
}

export function compactStudentHomeWork(
  hw: StudentHomeWork,
): CompactStudentHomeWork {
  return {
    homeworkTitle: hw.homeworkTitle,
    subjectName: hw.subjectName,
    className: hw.className,
    fromDateTime: hw.fromDateTime,
    expiredDateTime: hw.expiredDateTime,
    isDone: hw.isDone,
    mark: hw.mark,
    teacherComment: hw.teacherComment,
  };
}

export function compactHomework(hw: Homework): CompactHomework {
  return {
    title: hw.title,
    subjectName: hw.subjectName,
    description: hw.description,
    startDate: hw.startDate,
    endDate: hw.endDate,
    isDone: hw.isDone,
  };
}

export function compactNotification(n: Notification): CompactNotification {
  return {
    notificationId: n.notificationId,
    title: n.title,
    content: n.content,
    isRead: n.isRead,
    fromUserId: n.fromUserId,
    createdDate: n.createdDate,
  };
}

export function compactStudent(s: Student): CompactStudent {
  return {
    studentId: s.studentId,
    rollNumber: s.rollNumber,
    fullName: s.fullName,
    email: s.email,
    phoneNumber: s.phoneNumber,
    gender: s.gender,
    dateOfBirth: s.dateOfBirth,
    campusId: s.campusId,
    currentStatus: s.currentStatus,
  };
}

export function compactUser(u: User): CompactUser {
  return {
    id: u.id,
    name: u.name,
    userName: u.userName,
    rollNumber: u.rollNumber,
    email: u.email,
    phoneNumber: u.phoneNumber,
    campusId: u.campusId,
    isActive: u.isActive,
    gender: u.gender,
  };
}

export function compactDisciplineRuleStudent(
  row: DisciplineRuleStudent,
): CompactDisciplineRuleStudent {
  return {
    disciplineRuleId: row.disciplineRuleId,
    description: row.description,
    date: row.date,
    academic: row.academic,
    disciplineLevelId: row.disciplineLevelId,
  };
}

export function compactRewardStudent(row: RewardStudent): CompactRewardStudent {
  return {
    rewardId: row.rewardId,
    date: row.date,
    academic: row.academic,
    description: row.description,
    descriptionEnglish: row.descriptionEnglish,
    decisionCode: row.decisionCode,
  };
}

export function compactReward(row: Reward): CompactReward {
  return {
    code: row.code,
    title: row.title,
    nameEnglish: row.nameEnglish,
    description: row.description,
    decisionCode: row.decisionCode,
    date: row.date,
    organization: row.organization,
    isShowMark: row.isShowMark,
  };
}

/**
 * FSP-shaped tool compaction for live + mock adapters (shared DTOs).
 * Bespoke mappers first; everything else gets a recursive junk-field strip.
 */
export function compactFspToolResult(
  toolName: string,
  result: unknown,
): unknown {
  if (toolName === "getCalendarByStudentAndDateRange") {
    if (!Array.isArray(result)) return result;
    const entries = result.filter(isScheduleEntry).map(compactScheduleEntry);
    return {
      count: entries.length,
      entries,
    };
  }

  if (toolName === "getTimeSlotsByTerm") {
    if (!Array.isArray(result)) return result;
    return result.filter(isTimeSlot).map(compactTimeSlot);
  }

  if (
    toolName === "getMarkCommonByStudent" ||
    toolName === "getCoursesByTerm"
  ) {
    if (!Array.isArray(result)) return result;
    return result.filter(isMarkLike).map(compactMark);
  }

  if (toolName === "getEventsByTerm") {
    if (!Array.isArray(result)) return result;
    return result.filter(isEventStudent).map(compactEventStudent);
  }

  if (toolName === "getStudentHomeWorks") {
    if (!Array.isArray(result)) return result;
    return result.filter(isStudentHomeWork).map(compactStudentHomeWork);
  }

  if (toolName === "getUndoneHomework") {
    if (!Array.isArray(result)) return result;
    return result.filter(isHomework).map(compactHomework);
  }

  if (toolName === "getNotificationsByRecords") {
    if (!isNotificationsResult(result)) return stripJunkFields(result);
    return {
      numberOfUnreadNotifications: result.numberOfUnreadNotifications,
      notifications: result.notifications
        .filter(isNotification)
        .map(compactNotification),
    };
  }

  if (toolName === "getStudentById") {
    return isStudent(result) ? compactStudent(result) : stripJunkFields(result);
  }

  if (toolName === "getUserById") {
    return isUser(result) ? compactUser(result) : stripJunkFields(result);
  }

  if (toolName === "getDisciplineRulesByStudent") {
    if (!Array.isArray(result)) return result;
    return result
      .filter(isDisciplineRuleStudent)
      .map(compactDisciplineRuleStudent);
  }

  if (toolName === "getRewardsByStudent") {
    if (!Array.isArray(result)) return result;
    return result.filter(isRewardStudent).map(compactRewardStudent);
  }

  if (toolName === "getRewardsByCampus") {
    if (!Array.isArray(result)) return result;
    return result.filter(isReward).map(compactReward);
  }

  return stripJunkFields(result);
}
