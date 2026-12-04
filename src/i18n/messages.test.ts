import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import pt from "../../messages/pt.json";

type Messages = { readonly [key: string]: string | Messages };

/** Every leaf path, joined with "/" so a dotted key stays visible. */
function leafPaths(messages: Messages, prefix = ""): string[] {
  return Object.entries(messages).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}/${key}` : key;
    return typeof value === "string" ? [path] : leafPaths(value, path);
  });
}

describe("message files", () => {
  it("have no keys containing '.', which next-intl rejects at runtime", () => {
    const dotted = [...leafPaths(pt), ...leafPaths(en)].filter((path) =>
      path.split("/").some((key) => key.includes(".")),
    );
    expect(dotted).toEqual([]);
  });

  it("have the same keys in Portuguese and English", () => {
    expect(leafPaths(en).sort()).toEqual(leafPaths(pt).sort());
  });
});
