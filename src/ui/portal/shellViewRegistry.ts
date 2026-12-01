// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import type { AdapterFeatures } from "../../sdk/adapter";
import { PAGE_FEATURE, type PageId } from "./navCatalog";

/** Feature flags the shell uses to decide whether a nav chunk should load. */
export type ViewFeatureFlags = Pick<
  AdapterFeatures,
  (typeof PAGE_FEATURE)[PageId]
>;

/** Which view component is already loaded for each nav id. */
export type ViewLoadedFlags = Partial<Record<PageId, boolean>>;

/**
 * True when the active nav's feature is on but its lazy chunk is not yet
 * mounted — PortalShell shows ViewChunkSkeleton while this is true.
 */
export function viewChunkPending(
  activeNav: PageId,
  features: ViewFeatureFlags,
  loaded: ViewLoadedFlags,
): boolean {
  return features[PAGE_FEATURE[activeNav]] && !loaded[activeNav];
}
