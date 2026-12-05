import { describe, expect, it } from "vitest";
import en from "../../../messages/en.json";
import pt from "../../../messages/pt.json";
import {
  CONSENT_REQUEST_HREF,
  askedRecentlySince,
  consentRequest,
  whoToAsk,
} from "./consent-requests";

describe("whoToAsk", () => {
  it("asks the holders waiting for consent who were not asked lately", () => {
    expect(whoToAsk(["u1", "u2", "u3"], new Set(["u2"]))).toEqual(["u1", "u3"]);
  });

  it("asks each holder once", () => {
    expect(whoToAsk(["u1", "u1"], new Set())).toEqual(["u1"]);
  });
});

describe("askedRecentlySince", () => {
  it("looks back 7 days", () => {
    expect(askedRecentlySince(new Date("2026-12-05T10:00:00Z")).toISOString()).toBe(
      "2026-11-28T10:00:00.000Z",
    );
  });
});

describe("consentRequest", () => {
  it("is a system notification that opens My card", () => {
    const t = (key: string) => `[${key}]`;
    expect(consentRequest(t)).toEqual({
      type: "SYSTEM",
      title: "[consentTitle]",
      body: "[consentBody]",
      href: CONSENT_REQUEST_HREF,
    });
    expect(CONSENT_REQUEST_HREF).toBe("/profile/card");
  });

  it("has its text in both languages", () => {
    expect(pt.cardNotify.consentTitle).toMatch(/cartão/);
    expect(en.cardNotify.consentTitle).toMatch(/card/);
    expect(pt.cardNotify.consentBody.length).toBeGreaterThan(10);
    expect(en.cardNotify.consentBody.length).toBeGreaterThan(10);
  });
});
