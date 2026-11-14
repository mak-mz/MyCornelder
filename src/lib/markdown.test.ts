import { describe, expect, it } from "vitest";
import { markdownToText, renderMarkdown } from "./markdown";

describe("renderMarkdown", () => {
  it("renders headings, emphasis and links", () => {
    const html = renderMarkdown(
      "## Título\n\nTexto **forte** e [link](https://example.com)",
    );
    expect(html).toContain("<h2>Título</h2>");
    expect(html).toContain("<strong>forte</strong>");
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it("strips scripts, event handlers and javascript: URLs", () => {
    const html = renderMarkdown(
      '<script>alert(1)</script><a href="javascript:alert(1)" onclick="x()">x</a><img src="http://evil/x.png">',
    );
    expect(html).not.toContain("<script");
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("onclick");
    expect(html).not.toContain("http://evil");
  });

  it("downgrades h1 to allowed levels only", () => {
    expect(renderMarkdown("# Top")).not.toContain("<h1>");
  });
});

describe("markdownToText", () => {
  it("returns plain text and truncates with an ellipsis", () => {
    const text = markdownToText("**Olá** mundo, " + "palavra ".repeat(60), 40);
    expect(text.startsWith("Olá mundo")).toBe(true);
    expect(text.length).toBeLessThanOrEqual(40);
    expect(text.endsWith("…")).toBe(true);
  });
});
