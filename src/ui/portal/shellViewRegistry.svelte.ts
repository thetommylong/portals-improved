// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import type { PageId } from "./navCatalog";
import {
  viewChunkPending,
  type ViewFeatureFlags,
  type ViewLoadedFlags,
} from "./shellViewRegistry";

type ScheduleView = typeof import("./ScheduleView.svelte").default;
type MarksView = typeof import("./MarksView.svelte").default;
type FeedbackView = typeof import("./FeedbackView.svelte").default;
type HomeworksView = typeof import("./HomeworksView.svelte").default;
type EventsView = typeof import("./EventsView.svelte").default;
type StandingView = typeof import("./StandingView.svelte").default;
type ClubsView = typeof import("./ClubsView.svelte").default;

function loadChunk<T>(
  current: T | null,
  importer: () => Promise<{ default: T }>,
  assign: (component: T) => void,
  stillActive: () => boolean,
): void {
  if (current) return;
  void importer().then((mod) => {
    if (!stillActive()) return;
    assign(mod.default);
  });
}

/** Lazy nav view components + loaders for PortalShell. */
export class ShellViewRegistry {
  ScheduleViewComp = $state<ScheduleView | null>(null);
  MarksViewComp = $state<MarksView | null>(null);
  FeedbackViewComp = $state<FeedbackView | null>(null);
  HomeworksViewComp = $state<HomeworksView | null>(null);
  EventsViewComp = $state<EventsView | null>(null);
  StandingViewComp = $state<StandingView | null>(null);
  ClubsViewComp = $state<ClubsView | null>(null);

  loadedFlags(): ViewLoadedFlags {
    return {
      home: !!this.ScheduleViewComp,
      marks: !!this.MarksViewComp,
      feedback: !!this.FeedbackViewComp,
      homeworks: !!this.HomeworksViewComp,
      events: !!this.EventsViewComp,
      standing: !!this.StandingViewComp,
      clubs: !!this.ClubsViewComp,
    };
  }

  isPending(activeNav: PageId, features: ViewFeatureFlags): boolean {
    return viewChunkPending(activeNav, features, this.loadedFlags());
  }

  /**
   * Kick dynamic import for `nav` if that chunk is still null.
   * `stillActive` guards against stale assigns after a fast nav switch.
   */
  ensureLoaded(nav: PageId, stillActive: () => boolean): void {
    switch (nav) {
      case "home":
        loadChunk(
          this.ScheduleViewComp,
          () => import("./ScheduleView.svelte"),
          (component) => {
            this.ScheduleViewComp = component;
          },
          stillActive,
        );
        break;
      case "marks":
        loadChunk(
          this.MarksViewComp,
          () => import("./MarksView.svelte"),
          (component) => {
            this.MarksViewComp = component;
          },
          stillActive,
        );
        break;
      case "feedback":
        loadChunk(
          this.FeedbackViewComp,
          () => import("./FeedbackView.svelte"),
          (component) => {
            this.FeedbackViewComp = component;
          },
          stillActive,
        );
        break;
      case "homeworks":
        loadChunk(
          this.HomeworksViewComp,
          () => import("./HomeworksView.svelte"),
          (component) => {
            this.HomeworksViewComp = component;
          },
          stillActive,
        );
        break;
      case "events":
        loadChunk(
          this.EventsViewComp,
          () => import("./EventsView.svelte"),
          (component) => {
            this.EventsViewComp = component;
          },
          stillActive,
        );
        break;
      case "standing":
        loadChunk(
          this.StandingViewComp,
          () => import("./StandingView.svelte"),
          (component) => {
            this.StandingViewComp = component;
          },
          stillActive,
        );
        break;
      case "clubs":
        loadChunk(
          this.ClubsViewComp,
          () => import("./ClubsView.svelte"),
          (component) => {
            this.ClubsViewComp = component;
          },
          stillActive,
        );
        break;
    }
  }
}
