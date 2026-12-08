// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import { describe, expect, it } from "vitest";
import type {
  DisciplineRuleStudent,
  EventStudent,
  Homework,
  MarkCommon,
  Notification,
  Reward,
  RewardStudent,
  ScheduleEntry,
  Student,
  StudentHomeWork,
  TimeSlot,
  User,
} from "../../types/portal";
import {
  compactDisciplineRuleStudent,
  compactEventStudent,
  compactFspToolResult,
  compactHomework,
  compactMark,
  compactNotification,
  compactReward,
  compactRewardStudent,
  compactScheduleEntry,
  compactStudent,
  compactStudentHomeWork,
  compactUser,
  stripJunkFields,
} from "./fsp-tool-compact";

function entry(overrides: Partial<ScheduleEntry> = {}): ScheduleEntry {
  return {
    id: "uuid-should-drop",
    date: "2026-11-10",
    startDateTime: "2026-11-10T07:00:00",
    endDateTime: "2026-11-10T08:30:00",
    roomNo: "A201",
    lecturerName: "Dr. Test",
    subjectName: "Mathematics 1",
    expectedStyle: "offline",
    schedulePlanContent: "Long lesson plan that wastes tokens ".repeat(20),
    flmSessionNo: 3,
    className: "SE2026A",
    slotNo: 1,
    timeSlotId: "slot-uuid",
    status: "PRESENT",
    hasAbsenceRequest: false,
    absenceRequestReason: null,
    comment: "ignore",
    proctorComment: null,
    eduNextUrl: "https://fu.edunext.vn/course/1",
    googleMeetLink: "https://meet.google.com/abc",
    ...overrides,
  };
}

describe("stripJunkFields", () => {
  it("drops junk keys recursively without mutating input", () => {
    const raw = {
      name: "keep",
      createdDate: "drop",
      updatedDate: "drop",
      logs: null,
      campusId: "keep-campus",
      campusId1: "drop",
      campusId2: "drop",
      isMultiCampus: true,
      nested: { title: "ok", logs: "noise", createdDate: "x" },
      list: [{ code: "A", updatedDate: "y" }],
    };
    const snapshot = structuredClone(raw);

    expect(stripJunkFields(raw)).toEqual({
      name: "keep",
      campusId: "keep-campus",
      nested: { title: "ok" },
      list: [{ code: "A" }],
    });
    expect(raw).toEqual(snapshot);
  });

  it("passes through primitives and null", () => {
    expect(stripJunkFields(true)).toBe(true);
    expect(stripJunkFields(null)).toBe(null);
    expect(stripJunkFields("x")).toBe("x");
    expect(stripJunkFields(3)).toBe(3);
  });
});

describe("compactFspToolResult", () => {
  it("compacts calendar entries and drops noisy fields", () => {
    const raw = [
      entry(),
      entry({ date: "2026-11-11", subjectName: "English" }),
    ];
    const compacted = compactFspToolResult(
      "getCalendarByStudentAndDateRange",
      raw,
    );

    expect(compacted).toEqual({
      count: 2,
      entries: [compactScheduleEntry(raw[0]), compactScheduleEntry(raw[1])],
    });

    const text = JSON.stringify(compacted);
    expect(text).not.toContain("uuid-should-drop");
    expect(text).not.toContain("edunext");
    expect(text).not.toContain("Long lesson plan");
    expect(text.length).toBeLessThan(JSON.stringify(raw, null, 2).length / 2);
  });

  it("compacts time slots to label + clock range", () => {
    const slots: TimeSlot[] = [
      {
        timeSlotId: "ts-1",
        slot: 1,
        startHour: 7,
        startMinute: 0,
        endHour: 8,
        endMinute: 30,
        slotLabel: "Slot 1",
        termId: "term",
        campusId: "campus",
        isAttendance: true,
        createdDate: "x",
        updatedDate: "x",
        logs: null,
      },
    ];

    expect(compactFspToolResult("getTimeSlotsByTerm", slots)).toEqual([
      { slot: 1, label: "Slot 1", start: "07:00", end: "08:30" },
    ]);
  });

  it("compacts marks and courses", () => {
    const mark: MarkCommon = {
      courseId: "c1",
      studentId: "s1",
      subjectName: "Math",
      lecturerName: "Dr. A",
      averageMark: "8.5",
      averageMarkCN: "giỏi",
      commentGK: "ok mid",
      comment: "final ok",
      commentCN: "tốt",
      isJustUpdatedAverageMark: true,
      isMain: true,
      isFPT: true,
      showingMarkOnStudentPage: true,
      markDTO: { huge: true, nested: { waste: 1 } },
    };

    expect(compactFspToolResult("getMarkCommonByStudent", [mark])).toEqual([
      compactMark(mark),
    ]);
    expect(compactFspToolResult("getCoursesByTerm", [mark])).toEqual([
      compactMark(mark),
    ]);

    const text = JSON.stringify(
      compactFspToolResult("getMarkCommonByStudent", [mark]),
    );
    expect(text).not.toContain("markDTO");
    expect(text).not.toContain("isJustUpdated");
  });

  it("flattens event students", () => {
    const row: EventStudent = {
      event: {
        eventId: "e1",
        eventCode: "EV01",
        eventNameEnglish: "Hackathon",
        eventTypeId: "t",
        eventType: null,
        termId: "term",
        organization: "FPT",
        numberOfSlots: 50,
        registeredStartDate: "a",
        registeredEndDate: "b",
        startDate: "2026-01-01",
        endDate: "2026-01-02",
        feedbackStartDate: "x",
        feedbackEndDate: "y",
        location: "Hall A",
        currentOption: "opt",
        hasAttendance: true,
        hasIssuingCertificate: true,
        hasCreateStudent: false,
        eventGender: true,
        isMultiCampus: false,
        isCommon: true,
        isShowMark: false,
        title: "Hackathon Title",
        content: "long body",
        campusId: "c",
        campusId1: "c1",
        campusId2: "c2",
        approvedBy: null,
        isApproved: true,
        createdDate: "x",
        updatedDate: "y",
        logs: null,
      },
      eventStudent: { registered: true },
      currentServerDate: "now",
      organization: null,
    };

    expect(compactFspToolResult("getEventsByTerm", [row])).toEqual([
      compactEventStudent(row),
    ]);
    const text = JSON.stringify(compactFspToolResult("getEventsByTerm", [row]));
    expect(text).not.toContain("approvedBy");
    expect(text).not.toContain("hasIssuingCertificate");
    expect(text).not.toContain("feedbackStartDate");
  });

  it("compacts homework lists", () => {
    const studentHw: StudentHomeWork = {
      homeWorkStudentId: "hs1",
      homeworkId: "h1",
      courseId: "c",
      subjectId: "sub",
      subjectName: "English",
      classId: "cl",
      className: "SE1",
      teacherId: "t",
      teacherName: "Ms. B",
      teacherUsername: "msb",
      homeworkTitle: "Essay",
      homeworkContent: "Write 500 words",
      fromDateTime: "2026-01-01T00:00:00",
      expiredDateTime: "2026-01-10T00:00:00",
      homeworkFiles: ["https://file/a.pdf"],
      studentId: "s",
      studentName: "Stu",
      rollNumber: "R1",
      studentFiles: ["https://file/b.pdf"],
      isClosed: false,
      isDone: true,
      completedAt: "2026-01-05",
      studentContent: "done",
      studentTitle: "my essay",
      teacherComment: "good",
      mark: 9,
      campusId: "campus",
    };
    const undone: Homework = {
      homeWorkStudentId: "hs2",
      homeWorkId: "h2",
      studentId: "s",
      termId: "term",
      subjectName: "Math",
      title: "Worksheet",
      description: "pages 1-3",
      startDate: "2026-01-01",
      endDate: "2026-01-07",
      isDone: false,
      createdDate: "x",
      updatedDate: "y",
      logs: null,
    };

    expect(compactFspToolResult("getStudentHomeWorks", [studentHw])).toEqual([
      compactStudentHomeWork(studentHw),
    ]);
    expect(compactFspToolResult("getUndoneHomework", [undone])).toEqual([
      compactHomework(undone),
    ]);

    const text = JSON.stringify(
      compactFspToolResult("getStudentHomeWorks", [studentHw]),
    );
    expect(text).not.toContain("homeworkFiles");
    expect(text).not.toContain("studentFiles");
  });

  it("compacts notifications and keeps createdDate", () => {
    const note: Notification = {
      notificationId: "n1",
      notificationTypeId: "t",
      fromUserId: "u1",
      groupId: "g",
      relationId: "r",
      userId: "u2",
      appliedUserId: "u3",
      isRead: false,
      canBroadcast: true,
      previousValueJson: '{"waste":true}',
      currentValueJson: '{"waste":2}',
      title: "Hello",
      content: "Body",
      campusId: "c",
      userType: "student",
      createdDate: "2026-01-01T12:00:00",
      updatedDate: "2026-01-02T12:00:00",
    };

    expect(
      compactFspToolResult("getNotificationsByRecords", {
        numberOfUnreadNotifications: 1,
        notifications: [note],
      }),
    ).toEqual({
      numberOfUnreadNotifications: 1,
      notifications: [compactNotification(note)],
    });

    const text = JSON.stringify(
      compactFspToolResult("getNotificationsByRecords", {
        numberOfUnreadNotifications: 1,
        notifications: [note],
      }),
    );
    expect(text).toContain("2026-01-01T12:00:00");
    expect(text).not.toContain("previousValueJson");
    expect(text).not.toContain("currentValueJson");
  });

  it("compacts student and user profiles", () => {
    const student: Student = {
      studentId: "s1",
      rollNumber: "SE123",
      altStudentCode: "alt",
      middleName: null,
      cardID: "SECRET",
      dateOfIssue: "x",
      placeOfIssue: "y",
      address: "addr",
      street: "st",
      ward: "w",
      province: "p",
      homePhone: null,
      enrolDate: null,
      academicStartYear: 2024,
      academicEndYear: 2028,
      currentStatus: true,
      currentStatusNote: null,
      healthInsuranceNumber: "HI",
      externalID: "ext",
      nationality: null,
      ethnicity: null,
      religion: null,
      login: "login",
      firstName: "A",
      lastName: "B",
      fullName: "A B",
      email: "a@fpt.edu.vn",
      phoneNumber: "0123",
      isAvailable: true,
      gender: true,
      dateOfBirth: "2008-01-01",
      campusId: "c",
      isIssuedAccount: true,
      isChangedPassword: true,
      isActive: true,
      synchronizedUserIdWithFeId: true,
      createdDate: "x",
      updatedDate: "y",
    };
    const user: User = {
      id: "u1",
      campusId: "c",
      name: "A B",
      userName: "ab",
      rollNumber: "SE123",
      userType: "student",
      isActive: true,
      email: "a@fpt.edu.vn",
      emailFe: "a@fe.edu.vn",
      emailConfirmed: true,
      phoneNumber: "0123",
      googleMeetLink: "meet",
      gender: true,
      alternativeEmail: "alt@x.com",
      citizenCardId: "CC",
      lastLoginedInAt: null,
      hasInstalledAppMobile: false,
    };

    expect(compactFspToolResult("getStudentById", student)).toEqual(
      compactStudent(student),
    );
    expect(compactFspToolResult("getUserById", user)).toEqual(
      compactUser(user),
    );

    const studentText = JSON.stringify(
      compactFspToolResult("getStudentById", student),
    );
    expect(studentText).not.toContain("SECRET");
    expect(studentText).not.toContain("healthInsurance");
    expect(studentText).not.toContain("citizenCard");
  });

  it("compacts discipline and rewards", () => {
    const rule: DisciplineRuleStudent = {
      disciplineRuleStudentId: "drs1",
      disciplineRuleId: "dr1",
      studentId: "s",
      description: "Late",
      date: "2026-01-01",
      academic: "2025-2026",
      disciplineLevelId: "lvl",
      createdDate: "x",
      updatedDate: "y",
      logs: null,
    };
    const rewardStudent: RewardStudent = {
      rewardStudentId: "rs1",
      rewardId: "r1",
      reward: { nested: true },
      studentId: "s",
      date: "2026-01-01",
      academic: "2025-2026",
      description: "Prize",
      descriptionEnglish: "Prize EN",
      rewardBonusTypeId: "bt",
      rewardBonusType: { nested: true },
      bonusDetail: { nested: true },
      decisionCode: "D1",
      createdDate: "x",
      updatedDate: "y",
      logs: null,
    };
    const reward: Reward = {
      rewardId: "r1",
      code: "RW1",
      title: "Award",
      nameEnglish: "Award EN",
      description: "desc",
      decisionCode: "D1",
      date: "2026-01-01",
      startYear: 2025,
      rewardFrequencyId: "f",
      organization: "School",
      isShowMark: true,
      isCommon: true,
      hasTeacherRegister: false,
      campusId: "c",
      createdDate: "x",
      updatedDate: "y",
      logs: null,
    };

    expect(compactFspToolResult("getDisciplineRulesByStudent", [rule])).toEqual(
      [compactDisciplineRuleStudent(rule)],
    );
    expect(
      compactFspToolResult("getRewardsByStudent", [rewardStudent]),
    ).toEqual([compactRewardStudent(rewardStudent)]);
    expect(compactFspToolResult("getRewardsByCampus", [reward])).toEqual([
      compactReward(reward),
    ]);

    const text = JSON.stringify(
      compactFspToolResult("getRewardsByStudent", [rewardStudent]),
    );
    expect(text).not.toContain("bonusDetail");
    expect(text).not.toContain("rewardBonusType");
  });

  it("falls back to junk strip for other tools", () => {
    const payload = {
      foo: 1,
      createdDate: "drop-me",
      nested: { bar: 2, logs: null, campusId2: "x" },
    };
    expect(compactFspToolResult("getCampus", payload)).toEqual({
      foo: 1,
      nested: { bar: 2 },
    });
  });
});
