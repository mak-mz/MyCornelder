import { describe, expect, it } from "vitest";
import {
  CONFIGURABLE_TYPES,
  defaultInApp,
  effectivePreferences,
  isConfigurable,
  preferencesFromForm,
} from "./preferences";

describe("notification preferences", () => {
  it("keeps reactions off by default and everything else on", () => {
    expect(defaultInApp("PULSE_REACTION")).toBe(false);
    expect(defaultInApp("PULSE_MENTION")).toBe(true);
    expect(defaultInApp("ANNOUNCEMENT")).toBe(true);
  });

  it("never lets employees switch off acknowledgements, feedback replies or system messages", () => {
    expect(isConfigurable("DOCUMENT_ACK_REQUEST")).toBe(false);
    expect(isConfigurable("FEEDBACK_STATUS")).toBe(false);
    expect(isConfigurable("SYSTEM")).toBe(false);
    expect(isConfigurable("PULSE_COMMENT")).toBe(true);
  });

  it("merges saved choices over the defaults", () => {
    const current = effectivePreferences([
      { type: "PULSE_REACTION", inApp: true },
      { type: "ANNOUNCEMENT", inApp: false },
    ]);
    expect(current.PULSE_REACTION).toBe(true);
    expect(current.ANNOUNCEMENT).toBe(false);
    expect(current.PULSE_MENTION).toBe(true);
    expect(Object.keys(current)).toHaveLength(CONFIGURABLE_TYPES.length);
  });

  it("reads unchecked boxes as switched off", () => {
    const form = new FormData();
    form.set("PULSE_MENTION", "on");
    const choices = preferencesFromForm(form);
    expect(choices).toHaveLength(CONFIGURABLE_TYPES.length);
    expect(choices.find((c) => c.type === "PULSE_MENTION")?.inApp).toBe(true);
    expect(choices.find((c) => c.type === "PULSE_COMMENT")?.inApp).toBe(false);
  });
});
