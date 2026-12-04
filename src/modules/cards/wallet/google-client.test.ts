import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { GoogleWalletError, createGoogleWalletClient } from "./google-client";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const ACCOUNT = {
  clientEmail: "wallet@cdm.iam.gserviceaccount.com",
  privateKey: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
};
const API = "https://walletobjects.googleapis.com/walletobjects/v1";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

interface Call {
  url: string;
  method: string;
  body: string;
  auth: string | null;
}

/** A fetch that records calls and answers from a queue of [status, body]. */
function fakeFetch(answers: Array<[number, unknown]>) {
  const calls: Call[] = [];
  const queue = [...answers];
  const fetchImpl = async (input: string | URL | Request, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    calls.push({
      url: String(input),
      method: init?.method ?? "GET",
      body: typeof init?.body === "string" ? init.body : String(init?.body ?? ""),
      auth: headers.get("authorization"),
    });
    const [status, body] = queue.shift() ?? [500, {}];
    return new Response(JSON.stringify(body), { status });
  };
  return { calls, fetch: fetchImpl as typeof fetch };
}

const TOKEN: [number, unknown] = [200, { access_token: "tok-1", expires_in: 3600 }];

describe("createGoogleWalletClient", () => {
  it("gets an access token with a signed service-account assertion, then reuses it", async () => {
    const { calls, fetch } = fakeFetch([TOKEN, [200, {}], [200, {}]]);
    let now = 1_000_000;
    const client = createGoogleWalletClient({ account: ACCOUNT, fetch, now: () => now });

    await client.upsertClass({ id: "1.cls" });
    now += 60_000;
    await client.upsertClass({ id: "1.cls" });

    expect(calls.map((call) => call.url)).toEqual([
      TOKEN_URL,
      `${API}/genericClass`,
      `${API}/genericClass`,
    ]);
    const form = new URLSearchParams(calls[0].body);
    expect(form.get("grant_type")).toBe("urn:ietf:params:oauth:grant-type:jwt-bearer");
    const claims = JSON.parse(
      Buffer.from(form.get("assertion")!.split(".")[1], "base64url").toString(),
    );
    expect(claims).toMatchObject({
      iss: ACCOUNT.clientEmail,
      aud: TOKEN_URL,
      scope: "https://www.googleapis.com/auth/wallet_object.issuer",
      iat: 1000,
      exp: 4600,
    });
    expect(calls[1].auth).toBe("Bearer tok-1");
  });

  it("fetches a new token shortly before the old one expires", async () => {
    const { calls, fetch } = fakeFetch([
      TOKEN,
      [200, {}],
      [200, { access_token: "tok-2", expires_in: 3600 }],
      [200, {}],
    ]);
    let now = 0;
    const client = createGoogleWalletClient({ account: ACCOUNT, fetch, now: () => now });
    await client.upsertClass({ id: "1.cls" });
    now = 3_550_000;
    await client.upsertClass({ id: "1.cls" });
    expect(calls[3].auth).toBe("Bearer tok-2");
  });

  it("keeps an existing class as it is", async () => {
    const { calls, fetch } = fakeFetch([TOKEN, [409, { error: { code: 409 } }]]);
    const client = createGoogleWalletClient({ account: ACCOUNT, fetch, now: () => 0 });
    await expect(client.upsertClass({ id: "1.cls" })).resolves.toBeUndefined();
    expect(calls).toHaveLength(2);
  });

  it("inserts a new object, and replaces one that already exists", async () => {
    const { calls, fetch } = fakeFetch([TOKEN, [200, {}], [409, {}], [200, {}]]);
    const client = createGoogleWalletClient({ account: ACCOUNT, fetch, now: () => 0 });
    const object = { id: "1.card_a", classId: "1.cls" };

    await client.upsertObject(object);
    await client.upsertObject(object);

    expect(calls.slice(1).map((call) => [call.method, call.url])).toEqual([
      ["POST", `${API}/genericObject`],
      ["POST", `${API}/genericObject`],
      ["PUT", `${API}/genericObject/1.card_a`],
    ]);
    expect(JSON.parse(calls[3].body)).toEqual(object);
  });

  it("reports other failures with their status", async () => {
    const { fetch } = fakeFetch([TOKEN, [403, { error: { message: "forbidden" } }]]);
    const client = createGoogleWalletClient({ account: ACCOUNT, fetch, now: () => 0 });
    const failure = client.upsertObject({ id: "1.card_a", classId: "1.cls" });
    await expect(failure).rejects.toBeInstanceOf(GoogleWalletError);
    await expect(failure).rejects.toMatchObject({ status: 403 });
  });

  it("reports a refused token request", async () => {
    const { fetch } = fakeFetch([[400, { error: "invalid_grant" }]]);
    const client = createGoogleWalletClient({ account: ACCOUNT, fetch, now: () => 0 });
    await expect(client.upsertClass({ id: "1.cls" })).rejects.toMatchObject({
      status: 400,
    });
  });

  it("asks for one token when several calls start at once", async () => {
    const { calls, fetch } = fakeFetch([TOKEN, [200, {}], [200, {}]]);
    const client = createGoogleWalletClient({ account: ACCOUNT, fetch, now: () => 0 });
    await Promise.all([
      client.upsertClass({ id: "1.a" }),
      client.upsertClass({ id: "1.b" }),
    ]);
    expect(calls.filter((call) => call.url === TOKEN_URL)).toHaveLength(1);
  });

  it("tries again for a token after a refused request", async () => {
    const { calls, fetch } = fakeFetch([[500, {}], TOKEN, [200, {}]]);
    const client = createGoogleWalletClient({ account: ACCOUNT, fetch, now: () => 0 });
    await expect(client.upsertClass({ id: "1.a" })).rejects.toMatchObject({
      status: 500,
    });
    await client.upsertClass({ id: "1.a" });
    expect(calls.filter((call) => call.url === TOKEN_URL)).toHaveLength(2);
  });
});
