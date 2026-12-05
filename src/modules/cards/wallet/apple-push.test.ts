import http2 from "node:http2";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  type ApnsConnection,
  type AppleNotifyDeps,
  connectApns,
  notifyAppleDevices,
  pushPassUpdates,
  sharedApnsConnection,
} from "./apple-push";

const TOKEN_OK = "aa".repeat(32);
const TOKEN_GONE = "bb".repeat(32);
const TOKEN_BAD = "cc".repeat(32);
const TOKEN_ERROR = "dd".repeat(32);
const TOKEN_RESET = "ee".repeat(32);

/** A stand-in for APNs over cleartext HTTP/2. */
const received: { path: string; topic: string; body: string }[] = [];
const server = http2.createServer((request, response) => {
  let body = "";
  request.setEncoding("utf8");
  request.on("data", (chunk: string) => (body += chunk));
  request.on("end", () => {
    const path = String(request.headers[":path"]);
    received.push({ path, topic: String(request.headers["apns-topic"]), body });
    const reply = (status: number, reason?: string) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(reason ? JSON.stringify({ reason }) : "");
    };
    // The stream ends with no response and no error: only "close" fires.
    if (path.endsWith(TOKEN_RESET))
      request.stream.close(http2.constants.NGHTTP2_NO_ERROR);
    else if (path.endsWith(TOKEN_GONE)) reply(410, "Unregistered");
    else if (path.endsWith(TOKEN_BAD)) reply(400, "BadDeviceToken");
    else if (path.endsWith(TOKEN_ERROR)) reply(500, "InternalServerError");
    else reply(200);
  });
});
let origin = "";

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

describe("connectApns", () => {
  it("posts an empty update to the device's path with the pass type as topic", async () => {
    received.length = 0;
    const connection = connectApns({ origin, topic: "pass.mz.co.cornelder.card" });
    try {
      expect(await connection.send(TOKEN_OK)).toEqual({ status: 200 });
      expect(await connection.send(TOKEN_GONE)).toEqual({
        status: 410,
        reason: "Unregistered",
      });
    } finally {
      connection.close();
    }
    expect(received[0]).toEqual({
      path: `/3/device/${TOKEN_OK}`,
      topic: "pass.mz.co.cornelder.card",
      body: "{}",
    });
  });
});

describe("connectApns, when APNs drops a request", () => {
  it("fails the send instead of waiting forever", async () => {
    const connection = connectApns({ origin, topic: "pass.test" });
    try {
      await expect(connection.send(TOKEN_RESET)).rejects.toThrow();
    } finally {
      connection.close();
    }
  });
});

describe("pushPassUpdates", () => {
  it("counts deliveries and names the tokens Apple no longer knows", async () => {
    const connection = connectApns({ origin, topic: "pass.test" });
    try {
      const result = await pushPassUpdates(
        [TOKEN_OK, TOKEN_GONE, TOKEN_BAD, TOKEN_ERROR],
        connection,
      );
      expect(result).toEqual({ delivered: 1, gone: [TOKEN_GONE, TOKEN_BAD], failed: 1 });
    } finally {
      connection.close();
    }
  });

  it("counts a token whose request fails as failed, and goes on", async () => {
    const connection: ApnsConnection = {
      send: vi.fn(async (token: string) => {
        if (token === TOKEN_ERROR) throw new Error("reset");
        return { status: 200 };
      }),
      close: vi.fn(),
      isClosed: () => false,
    };
    expect(await pushPassUpdates([TOKEN_ERROR, TOKEN_OK], connection)).toEqual({
      delivered: 1,
      gone: [],
      failed: 1,
    });
  });
});

describe("sharedApnsConnection", () => {
  function fake(): ApnsConnection & { closed: boolean } {
    const connection = {
      closed: false,
      send: vi.fn(async () => ({ status: 200 })),
      close: vi.fn(() => {
        connection.closed = true;
      }),
      isClosed: () => connection.closed,
    };
    return connection;
  }

  it("connects on the first push and reuses the connection", async () => {
    const connect = vi.fn(fake);
    const shared = sharedApnsConnection(connect);
    expect(connect).not.toHaveBeenCalled();
    await shared.send(TOKEN_OK);
    await shared.send(TOKEN_GONE);
    expect(connect).toHaveBeenCalledOnce();
    shared.close();
    expect(connect.mock.results[0].value.close).toHaveBeenCalledOnce();
  });

  it("connects again when APNs closed the connection", async () => {
    const connect = vi.fn(fake);
    const shared = sharedApnsConnection(connect);
    await shared.send(TOKEN_OK);
    connect.mock.results[0].value.closed = true;
    await shared.send(TOKEN_OK);
    expect(connect).toHaveBeenCalledTimes(2);
  });

  it("closing before any push opens nothing", () => {
    const connect = vi.fn(fake);
    sharedApnsConnection(connect).close();
    expect(connect).not.toHaveBeenCalled();
  });
});

describe("notifyAppleDevices", () => {
  function deps(overrides: Partial<AppleNotifyDeps> = {}): AppleNotifyDeps {
    return {
      pushTokens: vi.fn(async () => [TOKEN_OK, TOKEN_GONE]),
      touch: vi.fn(async () => {}),
      connection: connectApns({ origin, topic: "pass.test" }),
      forget: vi.fn(async () => {}),
      logError: vi.fn(),
      ...overrides,
    };
  }

  it("marks the card changed, pushes to its devices and forgets the gone ones", async () => {
    const d = deps();
    try {
      expect(await notifyAppleDevices("cmcard0001", d)).toBe("pushed");
      expect(d.touch).toHaveBeenCalledWith("cmcard0001");
      expect(d.forget).toHaveBeenCalledWith([TOKEN_GONE]);
      // The connection is the batch's, closed by whoever opened it.
      expect(d.connection.isClosed()).toBe(false);
    } finally {
      d.connection.close();
    }
  });

  it("does nothing for a card on no device", async () => {
    const d = deps({ pushTokens: vi.fn(async () => []) });
    expect(await notifyAppleDevices("cmcard0001", d)).toBe("skipped");
    expect(d.touch).not.toHaveBeenCalled();
    d.connection.close();
  });

  it("logs instead of throwing when the push fails", async () => {
    const d = deps({
      touch: vi.fn(async () => {
        throw new Error("db down");
      }),
    });
    expect(await notifyAppleDevices("cmcard0001", d)).toBe("failed");
    expect(d.logError).toHaveBeenCalledWith(
      "cards.apple_wallet_push_failed",
      expect.any(Error),
      { cardId: "cmcard0001" },
    );
    d.connection.close();
  });
});
describe("pushPassUpdates concurrency", () => {
  it("sends a few at a time, not every token at once", async () => {
    let inFlight = 0;
    let peak = 0;
    const connection: ApnsConnection = {
      send: async () => {
        inFlight += 1;
        peak = Math.max(peak, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 2));
        inFlight -= 1;
        return { status: 200 };
      },
      close: () => {},
      isClosed: () => false,
    };
    const tokens = Array.from({ length: 25 }, (_, i) => i.toString(16).padStart(64, "0"));
    const outcome = await pushPassUpdates(tokens, connection);
    expect(outcome.delivered).toBe(25);
    expect(peak).toBeLessThanOrEqual(10);
  });
});
