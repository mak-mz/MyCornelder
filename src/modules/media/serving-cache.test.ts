import { describe, expect, it, vi } from "vitest";
import { createMediaCache } from "./serving-cache";

const sizeOf = (value: string) => value.length;

describe("createMediaCache", () => {
  it("loads once and serves later requests from memory", async () => {
    const cache = createMediaCache(sizeOf, { maxBytes: 100, ttlMs: 1000 });
    const load = vi.fn(async () => "bytes");

    expect(await cache.get("a", load)).toBe("bytes");
    expect(await cache.get("a", load)).toBe("bytes");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("shares one load between concurrent requests for the same id", async () => {
    const cache = createMediaCache(sizeOf, { maxBytes: 100, ttlMs: 1000 });
    const load = vi.fn(async () => "bytes");

    const results = await Promise.all([cache.get("a", load), cache.get("a", load)]);

    expect(results).toEqual(["bytes", "bytes"]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("does not cache missing assets", async () => {
    const cache = createMediaCache(sizeOf, { maxBytes: 100, ttlMs: 1000 });
    const load = vi.fn(async () => null);

    await cache.get("a", load);
    await cache.get("a", load);

    expect(load).toHaveBeenCalledTimes(2);
  });

  it("drops the least recently used entry when over the byte limit", async () => {
    const cache = createMediaCache(sizeOf, { maxBytes: 10, ttlMs: 1000 });
    await cache.get("a", async () => "aaaa");
    await cache.get("b", async () => "bbbb");
    await cache.get("a", async () => "unused"); // touch a: b is now oldest
    await cache.get("c", async () => "cccc"); // 12 bytes: evicts b

    const reloadA = vi.fn(async () => "aaaa");
    const reloadB = vi.fn(async () => "bbbb");
    await cache.get("a", reloadA);
    await cache.get("b", reloadB);

    expect(reloadA).not.toHaveBeenCalled();
    expect(reloadB).toHaveBeenCalledTimes(1);
  });

  it("never stores a value larger than the whole cache", async () => {
    const cache = createMediaCache(sizeOf, { maxBytes: 3, ttlMs: 1000 });
    await cache.get("big", async () => "toolarge");
    expect(cache.size).toBe(0);
  });

  it("reloads entries older than the time to live", async () => {
    let clock = 0;
    const cache = createMediaCache(sizeOf, {
      maxBytes: 100,
      ttlMs: 50,
      now: () => clock,
    });
    const load = vi.fn(async () => "bytes");

    await cache.get("a", load);
    clock = 51;
    await cache.get("a", load);

    expect(load).toHaveBeenCalledTimes(2);
  });

  it("lets a failed load be retried", async () => {
    const cache = createMediaCache(sizeOf, { maxBytes: 100, ttlMs: 1000 });
    await expect(
      cache.get("a", async () => {
        throw new Error("db down");
      }),
    ).rejects.toThrow("db down");

    expect(await cache.get("a", async () => "bytes")).toBe("bytes");
  });

  it("forget removes an entry", async () => {
    const cache = createMediaCache(sizeOf, { maxBytes: 100, ttlMs: 1000 });
    const load = vi.fn(async () => "bytes");
    await cache.get("a", load);
    cache.forget("a");
    await cache.get("a", load);
    expect(load).toHaveBeenCalledTimes(2);
  });
});
