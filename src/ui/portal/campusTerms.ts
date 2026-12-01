// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import { runtime } from "../../adapters/runtime.svelte";
import { t } from "../../i18n.svelte";
import { readTerms, writeTerms } from "../../marksCache";
import { noteFetchFailure } from "../../offline";
import type { Term } from "../../types/portal";

/**
 * Seed the term list from cache, then refresh from the campus.
 * `apply` runs as soon as cache is available so the picker paints before
 * the network returns. `read` is called after that await so a pick made
 * while the request is in flight is not overwritten.
 */
export async function loadCampusTerms(
  apply: (terms: Term[], selectedTermId: string) => void,
  read: () => { selectedTermId: string; termPicked: boolean },
): Promise<void> {
  const ctx = await runtime.adapter.getStudentContext();
  const campusId = ctx.campusId;
  const cached = readTerms(campusId);
  if (cached) apply(cached.terms, cached.defaultTermId);
  try {
    const [list, def] = await Promise.all([
      runtime.adapter.getTermsByCampus(campusId),
      runtime.adapter.getDefaultTerm(campusId),
    ]);
    writeTerms(campusId, list, def.termId);
    const { selectedTermId, termPicked } = read();
    const selected =
      !termPicked &&
      (!selectedTermId || !list.some((term) => term.termId === selectedTermId))
        ? def.termId
        : selectedTermId;
    apply(list, selected);
  } catch (err) {
    noteFetchFailure(err, {
      hasCache: !!cached,
      failMessage: t("toast.semestersFailed"),
      offlineMessage: t("toast.offline"),
    });
  }
}
