<script lang="ts">
  // SPDX-License-Identifier: AGPL-3.0-only
  // Copyright (C) 2026 thetommylong

  import { t } from "../../i18n.svelte";
  import Skeleton from "./Skeleton.svelte";

  let { count = 6 }: { count?: number } = $props();
</script>

<div
  class="sk-marks-grid"
  role="status"
  aria-busy="true"
  aria-label={t("status.loading")}
>
  <span class="sk-sr">{t("status.loading")}</span>
  {#each { length: count } as _, i (i)}
    <div class="sk-card" aria-hidden="true">
      <div class="sk-card-head">
        <Skeleton height="16px" width="70%" radius="var(--radius-control)" />
        <Skeleton height="20px" width="40px" radius="999px" />
      </div>
      <Skeleton height="12px" width="50%" radius="var(--radius-control)" />
      <div class="sk-mark-rows">
        <Skeleton height="10px" width="100%" radius="var(--radius-control)" />
        <Skeleton height="10px" width="92%" radius="var(--radius-control)" />
        <Skeleton height="10px" width="78%" radius="var(--radius-control)" />
      </div>
    </div>
  {/each}
</div>

<style>
  .sk-marks-grid {
    position: relative;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: 12px;
    margin: 0;
    padding: 16px 20px;
  }

  .sk-mark-rows {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 4px;
  }
</style>
