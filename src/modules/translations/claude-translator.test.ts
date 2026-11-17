import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const parse = vi.fn();

vi.mock("@anthropic-ai/sdk", () => {
  class APIError extends Error {
    status = 500;
  }
  class RateLimitError extends APIError {}
  class AuthenticationError extends APIError {}
  class Anthropic {
    static APIError = APIError;
    static RateLimitError = RateLimitError;
    static AuthenticationError = AuthenticationError;
    beta = { messages: { parse } };
  }
  return { default: Anthropic };
});

const { isClaudeConfigured, translateWithClaude } = await import("./claude-translator");

describe("translateWithClaude", () => {
  beforeEach(() => {
    parse.mockReset();
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("is off, and returns nothing, without an API key", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(isClaudeConfigured()).toBe(false);
    expect(await translateWithClaude({ title: "Olá" })).toBeNull();
    expect(parse).not.toHaveBeenCalled();
  });

  it("sends every field in one request and returns the parsed English", async () => {
    parse.mockResolvedValue({
      stop_reason: "end_turn",
      parsed_output: { title: "Welcome", body: "## Hello" },
    });

    const result = await translateWithClaude({ title: "Bem-vindos", body: "## Olá" });

    expect(result).toEqual({ title: "Welcome", body: "## Hello" });
    const request = parse.mock.calls[0]?.[0];
    expect(request).toMatchObject({
      model: "claude-opus-5-5",
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
    });
    expect(JSON.parse(request.messages[0].content)).toEqual({
      title: "Bem-vindos",
      body: "## Olá",
    });
  });

  it("returns nothing on a refusal or an API error, so the Portuguese stays", async () => {
    parse.mockResolvedValueOnce({ stop_reason: "refusal", parsed_output: null });
    expect(await translateWithClaude({ title: "Olá" })).toBeNull();

    parse.mockRejectedValueOnce(new Error("network down"));
    expect(await translateWithClaude({ title: "Olá" })).toBeNull();
  });
});
