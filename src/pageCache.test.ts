// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 thetommylong

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  cachedStudentIdFromPageCache,
  getJson,
  pageCacheKey,
  removeJson,
  setJson,
} from "./pageCache";

const mem = new Map<string, string>();

function memoryStorage(): Storage {
  return {
    get length() {
      return mem.size;
    },
    clear() {
      mem.clear();
    },
    getItem(k: string) {
      return mem.has(k) ? mem.get(k)! : null;
    },
    key(index: number) {
      return [...mem.keys()][index] ?? null;
    },
    removeItem(k: string) {
      mem.delete(k);
    },
    setItem(k: string, v: string) {
      mem.set(k, v);
    },
  };
}

describe("pageCache", () => {
  beforeEach(() => {
    mem.clear();
    vi.stubGlobal("localStorage", memoryStorage());
  });

  it("namespaces keys", () => {
    expect(pageCacheKey("cal", "s1", "w1")).toBe("pi:cache:cal:s1:w1");
  });

  it("round-trips JSON and removes", () => {
    setJson("pi:cache:t", { a: 1 });
    expect(getJson<{ a: number }>("pi:cache:t")).toEqual({ a: 1 });
    removeJson("pi:cache:t");
    expect(getJson("pi:cache:t")).toBeNull();
  });

  it("swallows quota errors on write", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => null,
      setItem: () => {
        throw new DOMException("quota", "QuotaExceededError");
      },
      removeItem: () => {},
    });
    expect(() => setJson("pi:cache:x", "y")).not.toThrow();
  });

  it("picks the most common student id from student-scoped cache keys", () => {
    mem.set(pageCacheKey("cal", "u-main", "index"), "{}");
    mem.set(pageCacheKey("marks", "u-main", "index"), "{}");
    mem.set(pageCacheKey("standing", "u-main"), "{}");
    mem.set(pageCacheKey("cal", "u-other", "index"), "{}");
    mem.set(pageCacheKey("terms", "campus-only"), "{}");
    expect(cachedStudentIdFromPageCache(memoryStorage())).toBe("u-main");
  });

  it("returns null when only campus-scoped cache exists", () => {
    mem.set(pageCacheKey("terms", "campus-only"), "{}");
    expect(cachedStudentIdFromPageCache(memoryStorage())).toBeNull();
  });
});
