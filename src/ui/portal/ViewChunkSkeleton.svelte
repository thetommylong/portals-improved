<script lang="ts">
  // SPDX-License-Identifier: AGPL-3.0-only
  // Copyright (C) 2026 thetommylong

  import { t } from "../../i18n.svelte";
  import Skeleton from "./Skeleton.svelte";
</script>

<div class="sk-chunk" role="status" aria-busy="true">
  <span class="sk-sr">{t("status.loading")}</span>
  <div class="sk-chunk-grid" aria-hidden="true">
    {#each { length: 4 } as _, i (i)}
      <div class="sk-card">
        <Skeleton height="16px" width="62%" radius="var(--radius-control)" />
        <Skeleton height="12px" width="40%" radius="var(--radius-control)" />
        <Skeleton height="12px" width="84%" radius="var(--radius-control)" />
        <Skeleton height="12px" width="70%" radius="var(--radius-control)" />
      </div>
    {/each}
  </div>
</div>

<style>
  .sk-chunk {
    position: relative;
    height: 100%;
    min-height: 240px;
    padding: 16px 20px;
    box-sizing: border-box;
  }

  .sk-chunk-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 12px;
  }
</style>
