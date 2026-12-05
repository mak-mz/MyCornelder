import { describe, expect, it } from "vitest";
import { applePassAuthToken, verifyApplePassAuthToken } from "./pass-token";

const SECRET = "a-test-secret-that-is-at-least-32-characters";

describe("applePassAuthToken", () => {
  it("is stable for a serial, so a rebuilt pass keeps the token the device holds", () => {
    expect(applePassAuthToken("serial-1", SECRET)).toBe(
      applePassAuthToken("serial-1", SECRET),
    );
  });

  it("differs per serial and per secret", () => {
    const token = applePassAuthToken("serial-1", SECRET);
    expect(applePassAuthToken("serial-2", SECRET)).not.toBe(token);
    expect(applePassAuthToken("serial-1", `${SECRET}-rotated`)).not.toBe(token);
  });

  it("meets Apple's minimum length of 16 characters", () => {
    expect(applePassAuthToken("serial-1", SECRET).length).toBeGreaterThanOrEqual(16);
  });

  it("refuses a short secret", () => {
    expect(() => applePassAuthToken("serial-1", "short")).toThrow();
  });
});

describe("verifyApplePassAuthToken", () => {
  it("accepts the token issued for that serial", () => {
    const token = applePassAuthToken("serial-1", SECRET);
    expect(verifyApplePassAuthToken("serial-1", token, SECRET)).toBe(true);
  });

  it("rejects another serial's token, a wrong token and an empty one", () => {
    const token = applePassAuthToken("serial-1", SECRET);
    expect(verifyApplePassAuthToken("serial-2", token, SECRET)).toBe(false);
    expect(verifyApplePassAuthToken("serial-1", `${token.slice(0, -1)}x`, SECRET)).toBe(
      false,
    );
    expect(verifyApplePassAuthToken("serial-1", "", SECRET)).toBe(false);
  });
});
