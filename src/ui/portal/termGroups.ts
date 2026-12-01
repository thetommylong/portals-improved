// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import type { Term } from "../../types/portal";

export interface TermGroup {
  label: string | null;
  items: Term[];
}

/** Split "Name (Parent)" semester labels into a main group plus labeled extras. */
export function groupTerms(terms: readonly Term[]): TermGroup[] {
  const main: Term[] = [];
  const extras = new Map<string, Term[]>();
  for (const term of terms) {
    const match = term.semesterName.match(/^(.*?)\s*\(([^)]*)\)$/);
    const inner = match?.[1]?.trim();
    const label = match?.[2];
    if (inner && label) {
      const list = extras.get(label) ?? [];
      list.push({ ...term, semesterName: inner });
      extras.set(label, list);
    } else {
      main.push(term);
    }
  }
  return [
    { label: null, items: main },
    ...[...extras].map(([label, items]) => ({ label, items })),
  ];
}
