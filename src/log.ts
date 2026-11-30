// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

type LogFn = (...args: unknown[]) => void;

export interface Logger {
  /** Always on — startup / notable lifecycle. */
  log: LogFn;
  /** Dev-only chatter (per-module loads, etc.). */
  debug: LogFn;
  warn: LogFn;
  error: LogFn;
}

function createLogFn(
  native: (...args: unknown[]) => void,
  prefix: string,
): LogFn {
  return (...args: unknown[]) => native(prefix, ...args);
}

const noop: LogFn = () => {};

export function createLogger(file: string): Logger {
  const prefix = `[Portals Improved] [${file}]`;
  return {
    log: createLogFn(console.log, prefix),
    debug: import.meta.env.DEV ? createLogFn(console.debug, prefix) : noop,
    warn: createLogFn(console.warn, prefix),
    error: createLogFn(console.error, prefix),
  };
}
