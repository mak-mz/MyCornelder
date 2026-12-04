import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CARD_TEMPLATE } from "../defaults";
import { sampleRecord } from "../template-designer";
import { type ApplePassCard, applePassAuthToken } from "./apple-pass";
import {
  type AppleServiceDeps,
  latestPass,
  listUpdatedPasses,
  logMessages,
  registerDevice,
  unregisterDevice,
} from "./apple-service";
import { testCertificates } from "./test-certificates";

const SECRET = "s".repeat(40);
const PASS_TYPE = "pass.mz.co.cornelder.card";
const SERIAL = "cmserial0001";
const DEVICE = "a1b2c3d4e5f60718293a4b5c6d7e8f90";
const PUSH_TOKEN = "ab".repeat(32);
const UPDATED = new Date("2026-12-05T10:00:00.250Z");
const AUTH = `ApplePass ${applePassAuthToken(SERIAL, SECRET)}`;

function passCard(): ApplePassCard {
  const draft = {
    name: "Cornelder",
    isDefault: true,
    departmentId: null,
    locationId: null,
    ...DEFAULT_CARD_TEMPLATE,
    fields: [...DEFAULT_CARD_TEMPLATE.fields],
  };
  return {
    id: "cmcard0001",
    appleSerial: SERIAL,
    locale: "pt",
    record: {
      ...sampleRecord(draft, "Ana Exemplo"),
      id: "cmcard0001",
      updatedAt: UPDATED,
    },
  };
}

function deps(overrides: Partial<AppleServiceDeps> = {}): AppleServiceDeps {
  return {
    settings: {
      config: { passTypeId: PASS_TYPE, teamId: "ABCDE12345" },
      certificates: testCertificates(),
      tokenSecret: SECRET,
    },
    findCardBySerial: vi.fn(async (serial: string) =>
      serial === SERIAL ? passCard() : null,
    ),
    register: vi.fn(async () => true),
    unregister: vi.fn(async () => {}),
    updatedSerials: vi.fn(async () => [{ serial: SERIAL, updatedAt: UPDATED }]),
    renderPass: vi.fn(async () => Buffer.from("pkpass")),
    allow: () => true,
    logWarn: vi.fn(),
    logError: vi.fn(),
    ...overrides,
  };
}

function request(
  method: string,
  headers: Record<string, string> = {},
  body?: unknown,
): Request {
  return new Request("https://intranet.cornelder.co.mz/api/wallet/apple/v1/x", {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const device = { deviceId: DEVICE, passTypeId: PASS_TYPE, serial: SERIAL };

describe("registerDevice", () => {
  it("stores the device's push token: 201 the first time, 200 after", async () => {
    const d = deps();
    const first = await registerDevice(
      device,
      request("POST", { authorization: AUTH }, { pushToken: PUSH_TOKEN }),
      d,
    );
    expect(first.status).toBe(201);
    expect(d.register).toHaveBeenCalledWith("cmcard0001", DEVICE, PUSH_TOKEN);

    const again = await registerDevice(
      device,
      request("POST", { authorization: AUTH }, { pushToken: PUSH_TOKEN }),
      deps({ register: vi.fn(async () => false) }),
    );
    expect(again.status).toBe(200);
  });

  it("refuses a wrong token, another pass type or an unknown serial", async () => {
    const d = deps();
    const body = { pushToken: PUSH_TOKEN };
    const wrongToken = await registerDevice(
      device,
      request("POST", { authorization: "ApplePass nope" }, body),
      d,
    );
    expect(wrongToken.status).toBe(401);
    const otherType = await registerDevice(
      { ...device, passTypeId: "pass.other" },
      request("POST", { authorization: AUTH }, body),
      d,
    );
    expect(otherType.status).toBe(404);
    const unknownAuth = `ApplePass ${applePassAuthToken("cmserial0002", SECRET)}`;
    const unknown = await registerDevice(
      { ...device, serial: "cmserial0002" },
      request("POST", { authorization: unknownAuth }, body),
      d,
    );
    expect(unknown.status).toBe(401);
    expect(d.register).not.toHaveBeenCalled();
  });

  it("refuses a push token or device id that is not Apple's shape", async () => {
    const d = deps();
    const badToken = await registerDevice(
      device,
      request("POST", { authorization: AUTH }, { pushToken: "../../evil" }),
      d,
    );
    expect(badToken.status).toBe(400);
    const badDevice = await registerDevice(
      { ...device, deviceId: "x/../y" },
      request("POST", { authorization: AUTH }, { pushToken: PUSH_TOKEN }),
      d,
    );
    expect(badDevice.status).toBe(404);
    expect(d.register).not.toHaveBeenCalled();
  });

  it("answers 404 while Apple Wallet is not set up", async () => {
    const response = await registerDevice(
      device,
      request("POST", { authorization: AUTH }, { pushToken: PUSH_TOKEN }),
      deps({ settings: null }),
    );
    expect(response.status).toBe(404);
  });
});

describe("unregisterDevice", () => {
  it("forgets the device for this pass", async () => {
    const d = deps();
    const response = await unregisterDevice(
      device,
      request("DELETE", { authorization: AUTH }),
      d,
    );
    expect(response.status).toBe(200);
    expect(d.unregister).toHaveBeenCalledWith("cmcard0001", DEVICE);
  });

  it("needs the pass's token", async () => {
    const d = deps();
    const response = await unregisterDevice(device, request("DELETE"), d);
    expect(response.status).toBe(401);
    expect(d.unregister).not.toHaveBeenCalled();
  });
});

describe("listUpdatedPasses", () => {
  const url = (since?: string) =>
    new Request(
      `https://intranet.cornelder.co.mz/api/wallet/apple/v1/devices/${DEVICE}/registrations/${PASS_TYPE}${
        since === undefined ? "" : `?passesUpdatedSince=${since}`
      }`,
    );

  it("lists the device's passes changed since the tag, with a new tag", async () => {
    const d = deps();
    const response = await listUpdatedPasses(
      { deviceId: DEVICE, passTypeId: PASS_TYPE },
      url("1764928800000"),
      d,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      serialNumbers: [SERIAL],
      lastUpdated: String(UPDATED.getTime()),
    });
    expect(d.updatedSerials).toHaveBeenCalledWith(DEVICE, new Date(1764928800000));
  });

  it("lists everything without a tag, or with one it cannot read", async () => {
    const d = deps();
    await listUpdatedPasses({ deviceId: DEVICE, passTypeId: PASS_TYPE }, url(), d);
    await listUpdatedPasses(
      { deviceId: DEVICE, passTypeId: PASS_TYPE },
      url("yesterday"),
      d,
    );
    expect(d.updatedSerials).toHaveBeenNthCalledWith(1, DEVICE, null);
    expect(d.updatedSerials).toHaveBeenNthCalledWith(2, DEVICE, null);
  });

  it("answers 204 when nothing changed", async () => {
    const response = await listUpdatedPasses(
      { deviceId: DEVICE, passTypeId: PASS_TYPE },
      url("1"),
      deps({ updatedSerials: vi.fn(async () => []) }),
    );
    expect(response.status).toBe(204);
  });
});

describe("latestPass", () => {
  const params = { passTypeId: PASS_TYPE, serial: SERIAL };

  it("sends the current pass with its last change", async () => {
    const d = deps();
    const response = await latestPass(params, request("GET", { authorization: AUTH }), d);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/vnd.apple.pkpass");
    expect(response.headers.get("last-modified")).toBe(UPDATED.toUTCString());
    expect(Buffer.from(await response.arrayBuffer()).toString()).toBe("pkpass");
    expect(d.renderPass).toHaveBeenCalledWith(passCard());
  });

  it("answers 304 when the phone's copy is current", async () => {
    const d = deps();
    const response = await latestPass(
      params,
      request("GET", { authorization: AUTH, "if-modified-since": UPDATED.toUTCString() }),
      d,
    );
    expect(response.status).toBe(304);
    expect(d.renderPass).not.toHaveBeenCalled();
  });

  it("sends the pass again when it changed after the phone's copy", async () => {
    const older = new Date(UPDATED.getTime() - 60_000).toUTCString();
    const response = await latestPass(
      params,
      request("GET", { authorization: AUTH, "if-modified-since": older }),
      deps(),
    );
    expect(response.status).toBe(200);
  });

  it("needs the pass's token", async () => {
    const response = await latestPass(params, request("GET"), deps());
    expect(response.status).toBe(401);
  });

  it("answers 500 and logs when the pass cannot be made", async () => {
    const d = deps({
      renderPass: vi.fn(async () => {
        throw new Error("bad key");
      }),
    });
    const response = await latestPass(params, request("GET", { authorization: AUTH }), d);
    expect(response.status).toBe(500);
    expect(d.logError).toHaveBeenCalledWith(
      "cards.apple_wallet_pass_failed",
      expect.any(Error),
      { cardId: "cmcard0001" },
    );
  });
});

describe("logMessages", () => {
  it("logs what Wallet reports, trimmed and capped", async () => {
    const d = deps();
    const logs = Array.from({ length: 30 }, (_, i) => `problem ${i} ${"x".repeat(600)}`);
    const response = await logMessages(request("POST", {}, { logs }), d);
    expect(response.status).toBe(200);
    expect(d.logWarn).toHaveBeenCalledTimes(1);
    const [, context] = vi.mocked(d.logWarn).mock.calls[0];
    const reported = context.logs as string[];
    expect(reported).toHaveLength(10);
    expect(reported.every((line) => line.length <= 300)).toBe(true);
  });

  it("ignores a body it cannot read", async () => {
    const d = deps();
    const response = await logMessages(request("POST", {}, { logs: "nope" }), d);
    expect(response.status).toBe(200);
    expect(d.logWarn).not.toHaveBeenCalled();
  });
});

describe("abuse limits", () => {
  it("answers 429 when a client fetches passes too often", async () => {
    const d = deps({ allow: () => false });
    const response = await latestPass(
      { passTypeId: PASS_TYPE, serial: SERIAL },
      request("GET", { authorization: AUTH }),
      d,
    );
    expect(response.status).toBe(429);
    expect(d.renderPass).not.toHaveBeenCalled();
  });

  it("ignores logs from a client over its limit", async () => {
    const d = deps({ allow: () => false });
    const response = await logMessages(request("POST", {}, { logs: ["x"] }), d);
    expect(response.status).toBe(429);
    expect(d.logWarn).not.toHaveBeenCalled();
  });

  it("refuses a large log body without reading it", async () => {
    const d = deps();
    const response = await logMessages(
      request("POST", {}, { logs: ["x".repeat(100 * 1024)] }),
      d,
    );
    expect(response.status).toBe(413);
    expect(d.logWarn).not.toHaveBeenCalled();
  });

  it("strips line breaks and control characters from logged lines", async () => {
    const d = deps();
    await logMessages(request("POST", {}, { logs: ["first\nfake entry\u001b[31m"] }), d);
    const [, context] = vi.mocked(d.logWarn).mock.calls[0];
    expect(context.logs).toEqual(["first fake entry [31m"]);
  });

  it("answers 401 when the card disappears while registering", async () => {
    const d = deps({
      register: vi.fn(async () => {
        throw Object.assign(new Error("fk"), { code: "P2003" });
      }),
    });
    const response = await registerDevice(
      device,
      request("POST", { authorization: AUTH }, { pushToken: PUSH_TOKEN }),
      d,
    );
    expect(response.status).toBe(401);
  });
});
