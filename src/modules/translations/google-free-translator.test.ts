import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { isFreeGoogleEnabled, readTranslation, translateWithFreeGoogle } =
  await import("./google-free-translator");

const fetchMock = vi.fn();

const DICTIONARY: Record<string, string> = {
  "Bom dia a todos": "Good morning everyone",
  "Veja [o portal": "See [the portal",
  "**Atenção** ao turno": "**Attention** to the shift",
  Aviso: "Notice",
};

/** Answers like the real endpoint: one chunk per line, newlines kept. */
function answerFromDictionary() {
  fetchMock.mockImplementation(async (_url: string, init: RequestInit) => {
    const text = new URLSearchParams(String(init.body)).get("q") ?? "";
    const chunks = text.split(/(?<=\n)/).map((line) => {
      const bare = line.replace(/\n$/, "");
      const translated = DICTIONARY[bare] ?? bare;
      return [line.endsWith("\n") ? `${translated}\n` : translated, line];
    });
    return new Response(JSON.stringify([chunks, null, "pt"]), { status: 200 });
  });
}

describe("translateWithFreeGoogle", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("NODE_ENV", "production");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("is off in unit tests and when TRANSLATION_ENGINE=off", async () => {
    vi.stubEnv("TRANSLATION_ENGINE", "off");
    expect(isFreeGoogleEnabled()).toBe(false);
    expect(await translateWithFreeGoogle({ title: "Olá" })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();

    vi.stubEnv("TRANSLATION_ENGINE", "");
    vi.stubEnv("NODE_ENV", "test");
    expect(isFreeGoogleEnabled()).toBe(false);
  });

  it("translates the text and keeps links, Markdown and line breaks as written", async () => {
    answerFromDictionary();

    const result = await translateWithFreeGoogle({
      title: "Bom dia a todos",
      body: "## Aviso\n**Atenção** ao turno\nVeja [o portal](https://cdm.co.mz/x)",
    });

    expect(result).toEqual({
      title: "Good morning everyone",
      body: "## Notice\n**Attention** to the shift\nSee [the portal](https://cdm.co.mz/x)",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("sl=pt&tl=en");
    expect(url).not.toContain("q=");
    expect(init.method).toBe("POST");
  });

  it("returns nothing when the service refuses or the network fails", async () => {
    fetchMock.mockResolvedValueOnce(new Response("Too many", { status: 429 }));
    expect(await translateWithFreeGoogle({ title: "Olá" })).toBeNull();

    fetchMock.mockRejectedValueOnce(new Error("network down"));
    expect(await translateWithFreeGoogle({ title: "Olá" })).toBeNull();

    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 200 }));
    expect(await translateWithFreeGoogle({ title: "Olá" })).toBeNull();
  });
});

describe("readTranslation", () => {
  it("joins the translated chunks", () => {
    expect(
      readTranslation([
        [
          ["Good morning.\n", "Bom dia.\n"],
          ["Bye", "Adeus"],
        ],
        null,
        "pt",
      ]),
    ).toBe("Good morning.\nBye");
  });
});
