import { describe, expect, it } from "vitest";
import { createRateLimiter } from "./rate-limit";

function clock(start = 0) {
  let current = start;
  return {
    now: () => current,
    advance: (ms: number) => {
      current += ms;
    },
  };
}

describe("createRateLimiter", () => {
  it("allows attempts up to the limit and blocks the next one", () => {
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now: clock().now });

    expect(limiter.check("k").allowed).toBe(true);
    expect(limiter.check("k").allowed).toBe(true);
    expect(limiter.check("k").remaining).toBe(0);

    const blocked = limiter.check("k");
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBe(1000);
  });

  it("opens a new window once the previous one expires", () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 500, now: time.now });

    expect(limiter.check("k").allowed).toBe(true);
    expect(limiter.check("k").allowed).toBe(false);

    time.advance(500);
    expect(limiter.check("k").allowed).toBe(true);
  });

  it("tracks keys independently", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: clock().now });

    expect(limiter.check("a").allowed).toBe(true);
    expect(limiter.check("b").allowed).toBe(true);
    expect(limiter.check("a").allowed).toBe(false);
  });

  it("reset clears a key", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: clock().now });

    limiter.check("k");
    limiter.reset("k");
    expect(limiter.check("k").allowed).toBe(true);
  });
});
