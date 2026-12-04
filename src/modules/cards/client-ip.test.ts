import { describe, expect, it } from "vitest";
import { clientIp } from "./client-ip";

const headers = (init: Record<string, string>) => new Headers(init);

describe("clientIp", () => {
  it("prefers the address Vercel's edge sets", () => {
    expect(
      clientIp(
        headers({
          "x-vercel-forwarded-for": "198.51.100.7",
          "x-real-ip": "203.0.113.1",
          "x-forwarded-for": "10.0.0.1, 203.0.113.1",
        }),
      ),
    ).toBe("198.51.100.7");
  });

  it("falls back to x-real-ip", () => {
    expect(clientIp(headers({ "x-real-ip": "203.0.113.1" }))).toBe("203.0.113.1");
  });

  it("takes the last x-forwarded-for entry, which the nearest proxy added", () => {
    // The first entries are whatever the client sent, so they can be spoofed.
    expect(
      clientIp(headers({ "x-forwarded-for": "1.2.3.4, 5.6.7.8, 203.0.113.9" })),
    ).toBe("203.0.113.9");
  });

  it("is null when no header names the client", () => {
    expect(clientIp(headers({}))).toBeNull();
    expect(clientIp(headers({ "x-forwarded-for": " , " }))).toBeNull();
  });
});
