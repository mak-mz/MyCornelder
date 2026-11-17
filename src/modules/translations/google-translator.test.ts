import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { isGoogleConfigured, translateWithGoogle } = await import("./google-translator");

const fetchMock = vi.fn();

/** Echoes what was sent, with "PT:" swapped for "EN:", like a translator would. */
function echoTranslations() {
  fetchMock.mockImplementation(async (_url: string, init: RequestInit) => {
    const { q } = JSON.parse(String(init.body)) as { q: string[] };
    return new Response(
      JSON.stringify({
        data: {
          translations: q.map((text) => ({
            translatedText: text.replace(/PT:/g, "EN:"),
          })),
        },
      }),
      { status: 200 },
    );
  });
}

describe("translateWithGoogle", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("GOOGLE_TRANSLATE_API_KEY", "test-key");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("is off, and sends nothing, without an API key", async () => {
    vi.stubEnv("GOOGLE_TRANSLATE_API_KEY", " ");
    expect(isGoogleConfigured()).toBe(false);
    expect(await translateWithGoogle({ title: "Olá" })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends HTML from Portuguese to English with the key in a header, not the URL", async () => {
    echoTranslations();

    const result = await translateWithGoogle({
      title: "PT: Bem-vindos à Cornelder",
      body: "## PT: Olá\n**PT: nota**",
    });

    expect(result).toEqual({
      title: "EN: Bem-vindos à Cornelder",
      body: "## EN: Olá\n**EN: nota**",
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).not.toContain("test-key");
    expect(init.headers).toMatchObject({ "X-Goog-Api-Key": "test-key" });
    expect(JSON.parse(String(init.body))).toMatchObject({
      source: "pt",
      target: "en",
      format: "html",
    });
  });

  it("splits a long text into several pieces and joins them back in order", async () => {
    echoTranslations();
    const paragraph = `PT: ${"a".repeat(3_000)}\n`;

    const result = await translateWithGoogle({ body: paragraph.repeat(20) });

    expect(result?.body).toBe(paragraph.replace("PT:", "EN:").repeat(20));
    const sent = fetchMock.mock.calls.flatMap(
      ([, init]) => (JSON.parse(String((init as RequestInit).body)) as { q: string[] }).q,
    );
    expect(sent.length).toBeGreaterThan(1);
    expect(fetchMock.mock.calls.length).toBeGreaterThan(1);
  });

  it("returns nothing when Google refuses or the network fails", async () => {
    fetchMock.mockResolvedValueOnce(new Response("API key not valid", { status: 403 }));
    expect(await translateWithGoogle({ title: "Olá" })).toBeNull();

    fetchMock.mockRejectedValueOnce(new Error("network down"));
    expect(await translateWithGoogle({ title: "Olá" })).toBeNull();

    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 200 }));
    expect(await translateWithGoogle({ title: "Olá" })).toBeNull();
  });
});
