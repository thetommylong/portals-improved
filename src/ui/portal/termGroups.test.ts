// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import { describe, expect, it } from "vitest";
import type { Term } from "../../types/portal";
import { groupTerms } from "./termGroups";

function term(semesterName: string): Term {
  return { termId: semesterName, semesterName } as Term;
}

describe("groupTerms", () => {
  it("keeps plain names in the main group and splits parenthetical labels", () => {
    const groups = groupTerms([
      term("Spring 2026"),
      term("Fall 2025 (HN)"),
      term("Summer 2025 (HN)"),
      term("Spring 2025 (HCM)"),
    ]);
    expect(groups).toEqual([
      { label: null, items: [term("Spring 2026")] },
      {
        label: "HN",
        items: [
          { ...term("Fall 2025 (HN)"), semesterName: "Fall 2025" },
          { ...term("Summer 2025 (HN)"), semesterName: "Summer 2025" },
        ],
      },
      {
        label: "HCM",
        items: [{ ...term("Spring 2025 (HCM)"), semesterName: "Spring 2025" }],
      },
    ]);
  });

  it("leaves a name with an empty parenthetical in the main group", () => {
    expect(groupTerms([term("Spring ()")])).toEqual([
      { label: null, items: [term("Spring ()")] },
    ]);
  });
});
