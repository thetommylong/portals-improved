// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong
/** Shared `__BUILD__` fields for vite + site configs. */
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

export type BuildChannel = "release" | "dev" | "unreleased";

export function readBuildMeta(mode?: string): {
  commit: string;
  version: string;
  channel: BuildChannel;
} {
  const pkg = JSON.parse(
    readFileSync(new URL("./package.json", import.meta.url), "utf8"),
  ) as { version?: string };
  const version = pkg.version ?? "0.0.0";
  return {
    commit: shortCommit(),
    version,
    channel: resolveChannel(version, mode),
  };
}

function shortCommit(): string {
  try {
    return execSync("git rev-parse --short HEAD", {
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim();
  } catch {
    return "dev";
  }
}

function resolveChannel(version: string, mode?: string): BuildChannel {
  // Vite serve / `mode: development` — local HMR userscript.
  if (mode === "development") return "dev";
  // Tagged release builds (CI checkout of vX.Y.Z) — exact match on HEAD.
  if (headMatchesTag(`v${version}`) || headMatchesTag(version)) {
    return "release";
  }
  return "unreleased";
}

function headMatchesTag(tag: string): boolean {
  try {
    const exact = execSync("git describe --tags --exact-match HEAD", {
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim();
    return exact === tag;
  } catch {
    return false;
  }
}
