import { describe, expect, it } from "vitest";
import { MAX_MENTIONS } from "./constants";
import {
  excerpt,
  extractMentionIds,
  foldForSearch,
  nameMatches,
  mentionToken,
  parseMentionPicks,
  plainText,
  splitMentions,
  toEditorText,
  toStoredBody,
} from "./mentions";

const ANA = "cmanaaaaaaaaaaa1";
const RUI = "cmruiiiiiiiiiii2";

describe("extractMentionIds", () => {
  it("returns each mentioned user once, in order", () => {
    const body = `Obrigado @[Ana Silva](${ANA}) e @[Rui](${RUI}), e outra vez @[Ana](${ANA})!`;
    expect(extractMentionIds(body)).toEqual([ANA, RUI]);
  });

  it("ignores malformed tokens and plain @ signs", () => {
    expect(extractMentionIds("email@cornelder.co.mz @Ana @[Ana]() @[x](BAD-ID)")).toEqual(
      [],
    );
  });

  it("caps the number of mentions", () => {
    const body = Array.from(
      { length: MAX_MENTIONS + 5 },
      (_, i) => `@[P${i}](cmuser${String(i).padStart(10, "0")})`,
    ).join(" ");
    expect(extractMentionIds(body)).toHaveLength(MAX_MENTIONS);
  });
});

describe("splitMentions", () => {
  it("splits text and mentions, keeping surrounding text intact", () => {
    expect(splitMentions(`Olá @[Ana](${ANA}), bem-vinda.`)).toEqual([
      { type: "text", text: "Olá " },
      { type: "mention", userId: ANA, hint: "Ana" },
      { type: "text", text: ", bem-vinda." },
    ]);
  });

  it("keeps HTML as literal text (rendering escapes it)", () => {
    expect(splitMentions("<script>alert(1)</script>")).toEqual([
      { type: "text", text: "<script>alert(1)</script>" },
    ]);
  });
});

describe("plainText", () => {
  it("uses the real name from the database, not the token hint", () => {
    const names = new Map([[ANA, "Ana Silva"]]);
    expect(plainText(`Parabéns @[Administração](${ANA})`, names)).toBe(
      "Parabéns @Ana Silva",
    );
  });
});

describe("mentionToken", () => {
  it("strips characters that would break the token", () => {
    expect(mentionToken("Ana [CdM] (Beira)", ANA)).toBe(`@[Ana  CdM   Beira](${ANA})`);
    expect(extractMentionIds(mentionToken("Ana ]) hack", ANA))).toEqual([ANA]);
  });
});

describe("toEditorText / toStoredBody", () => {
  it("round-trips a body through the editor", () => {
    const body = `Bom trabalho @[Ana](${ANA}) e @[Rui](${RUI})!`;
    const { text, picks } = toEditorText(body, {
      [ANA]: "Ana Silva",
      [RUI]: "Rui Mondlane",
    });
    expect(text).toBe("Bom trabalho @Ana Silva e @Rui Mondlane!");
    expect(extractMentionIds(toStoredBody(text, picks))).toEqual([ANA, RUI]);
  });

  it("prefers the longer name and respects word boundaries", () => {
    const picks = [
      { userId: ANA, name: "Ana" },
      { userId: RUI, name: "Ana Maria" },
    ];
    const stored = toStoredBody("Olá @Ana Maria e @Ana, mas não @Anabela.", picks);
    expect(splitMentions(stored).filter((s) => s.type === "mention")).toEqual([
      { type: "mention", userId: RUI, hint: "Ana Maria" },
      { type: "mention", userId: ANA, hint: "Ana" },
    ]);
    expect(stored).toContain("@Anabela");
  });

  it("drops a pick whose name was removed from the text", () => {
    expect(toStoredBody("Sem menções", [{ userId: ANA, name: "Ana" }])).toBe(
      "Sem menções",
    );
  });

  it("treats names with regex characters literally", () => {
    const stored = toStoredBody("@Dr. (Ana)", [{ userId: ANA, name: "Dr. (Ana)" }]);
    expect(extractMentionIds(stored)).toEqual([ANA]);
  });
});

describe("parseMentionPicks", () => {
  it("reads valid picks and drops duplicates", () => {
    const raw = JSON.stringify([
      { userId: ANA, name: " Ana Silva " },
      { userId: ANA, name: "Ana" },
      { userId: RUI, name: "Rui" },
    ]);
    expect(parseMentionPicks(raw)).toEqual([
      { userId: ANA, name: "Ana Silva" },
      { userId: RUI, name: "Rui" },
    ]);
  });

  it("ignores malformed input instead of failing", () => {
    expect(parseMentionPicks(undefined)).toEqual([]);
    expect(parseMentionPicks("{not json")).toEqual([]);
    expect(parseMentionPicks(JSON.stringify({ userId: ANA }))).toEqual([]);
    expect(
      parseMentionPicks(
        JSON.stringify([{ userId: "x'; DROP", name: "A" }, { name: "B" }]),
      ),
    ).toEqual([]);
  });

  it("caps the number of picks", () => {
    const many = Array.from({ length: MAX_MENTIONS + 5 }, (_, i) => ({
      userId: `cmuser${String(i).padStart(10, "0")}`,
      name: `P${i}`,
    }));
    expect(parseMentionPicks(JSON.stringify(many))).toHaveLength(MAX_MENTIONS);
  });
});

describe("nameMatches", () => {
  it("ignores accents and case", () => {
    expect(foldForSearch("Luísa CÔSSA")).toBe("luisa cossa");
    expect(nameMatches("Luísa Cossa", "luis")).toBe(true);
    expect(nameMatches("João Mondlane", "Joao mon")).toBe(true);
  });

  it("matches word starts only, for every word typed", () => {
    expect(nameMatches("Luísa Cossa", "ossa")).toBe(false);
    expect(nameMatches("Luísa Cossa", "lu co")).toBe(true);
    expect(nameMatches("Luísa Cossa", "lu xa")).toBe(false);
  });
});

describe("excerpt", () => {
  it("keeps short text and shortens long text at a word boundary", () => {
    expect(excerpt("curto")).toBe("curto");
    const long = "palavra ".repeat(40);
    const result = excerpt(long, 50);
    expect(result.length).toBeLessThanOrEqual(51);
    expect(result.endsWith("…")).toBe(true);
    expect(result).not.toMatch(/ …$/);
  });
});
