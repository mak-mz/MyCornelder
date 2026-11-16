import { redirect } from "next/navigation";
import { describe, expect, it } from "vitest";
import { isRedirect } from "./actions";

describe("isRedirect", () => {
  it("recognises the error thrown by redirect()", () => {
    let thrown: unknown;
    try {
      redirect("/news");
    } catch (error: unknown) {
      thrown = error;
    }
    expect(isRedirect(thrown)).toBe(true);
  });

  it("ignores ordinary errors and other values", () => {
    expect(isRedirect(new Error("NEXT_REDIRECT"))).toBe(false);
    expect(isRedirect({ digest: "NEXT_NOT_FOUND" })).toBe(false);
    expect(isRedirect(null)).toBe(false);
  });
});
