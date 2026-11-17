import { describe, expect, it } from "vitest";
import {
  fromTranslatedHtml,
  splitForTranslation,
  splitProtected,
  toTranslatableHtml,
} from "./markup";

describe("toTranslatableHtml", () => {
  it("keeps proper nouns, links and e-mails out of the translation", () => {
    const html = toTranslatableHtml(
      "A Cornelder em Beira: veja [o portal](https://cdm.co.mz/a_b) ou rh@cdm.co.mz",
    );
    expect(html).toBe(
      'A <span translate="no">Cornelder</span> em <span translate="no">Beira</span>: veja [o portal<span translate="no">](https://cdm.co.mz/a_b)</span> ou <span translate="no">rh@cdm.co.mz</span>',
    );
  });

  it("does not protect a proper noun inside a longer word", () => {
    expect(toTranslatableHtml("MyCornelder")).toBe(
      '<span translate="no">MyCornelder</span>',
    );
    expect(toTranslatableHtml("Pulseira")).toBe("Pulseira");
  });

  it("turns bold into <b>, line breaks into <br> and escapes HTML", () => {
    expect(toTranslatableHtml("**Atenção** a <b> & co\nfim")).toBe(
      "<b>Atenção</b> a &lt;b&gt; &amp; co<br>fim",
    );
  });

  it("protects Markdown markers at the start of a line, hashtags and mentions", () => {
    expect(toTranslatableHtml("## Título\n- item #segurança @ana.silva")).toBe(
      '<span translate="no">## </span>Título<br><span translate="no">- </span>item <span translate="no">#segurança</span> <span translate="no">@ana.silva</span>',
    );
  });
});

describe("fromTranslatedHtml", () => {
  it("restores the protected parts, bold, line breaks and entities", () => {
    const translated =
      '<span translate="no">## </span> Title<br> <b> Attention </b> to &lt;b&gt; &amp; it&#39;s in <span translate="no">Beira</span>';
    expect(fromTranslatedHtml(translated)).toBe(
      "## Title\n**Attention** to <b> & it's in Beira",
    );
  });

  it("round-trips text that the translator returns unchanged", () => {
    const source =
      "# Aviso\n\n**Hoje** às 10h, veja https://x.co/a?b=1&c=2 e `npm run`\n1. um\n2. dois";
    expect(fromTranslatedHtml(toTranslatableHtml(source))).toBe(source);
  });
});

describe("splitForTranslation", () => {
  it("keeps short text whole", () => {
    expect(splitForTranslation("curto", 10)).toEqual(["curto"]);
  });

  it("cuts at line ends and loses nothing", () => {
    const text = "linha um\nlinha dois\n\nlinha três que é longa\n";
    const pieces = splitForTranslation(text, 12);
    expect(pieces.join("")).toBe(text);
    expect(pieces.length).toBeGreaterThan(1);
  });

  it("hard-splits a single line longer than the limit", () => {
    expect(splitForTranslation("abcdefghij", 4)).toEqual(["abcd", "efgh", "ij"]);
  });
});

describe("splitProtected", () => {
  it("keeps links, Markdown markers and line breaks apart from the text", () => {
    const parts = splitProtected("## Aviso\nVeja [o portal](https://x.co) e a Cornelder");
    expect(parts.map((part) => part.text).join("")).toBe(
      "## Aviso\nVeja [o portal](https://x.co) e a Cornelder",
    );
    expect(parts.filter((part) => part.translate).map((part) => part.text)).toEqual([
      "Aviso",
      "Veja [o portal",
      " e a Cornelder",
    ]);
  });
});
