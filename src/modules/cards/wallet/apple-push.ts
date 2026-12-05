import http2 from "node:http2";
import type { LogError } from "../public-routes";

/**
 * Tells iPhones that a card's pass changed: an empty push per device over
 * APNs, authenticated with the pass type certificate. Wallet then asks the
 * web service which passes changed and fetches them.
 */

export const APNS_ORIGIN = "https://api.push.apple.com";
const REQUEST_TIMEOUT_MS = 10_000;
const SESSION_IDLE_MS = 30_000;
const CLOSE_GRACE_MS = 5_000;
/** Devices pushed at once on one connection. */
const MAX_CONCURRENT_PUSHES = 10;
/** Apple's answers that mean the device no longer holds a pass from us. */
const GONE_REASONS = new Set([
  "BadDeviceToken",
  "DeviceTokenNotForTopic",
  "Unregistered",
]);

export interface ApnsResult {
  status: number;
  reason?: string;
}

export interface ApnsConnection {
  send(pushToken: string): Promise<ApnsResult>;
  close(): void;
  /** True once closed by us, or by APNs or the network. */
  isClosed(): boolean;
}

export interface ApnsOptions {
  origin: string;
  /** The pass type identifier. */
  topic: string;
  /** The pass type certificate; left out only against a local test server. */
  tls?: { cert: string; key: string; passphrase?: string };
}

function parseReason(body: string): string | undefined {
  try {
    const parsed: unknown = JSON.parse(body);
    const reason = (parsed as { reason?: unknown } | null)?.reason;
    return typeof reason === "string" ? reason : undefined;
  } catch {
    return undefined;
  }
}

function sendOnce(
  session: http2.ClientHttp2Session,
  topic: string,
  pushToken: string,
): Promise<ApnsResult> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const settle = (finish: () => void) => {
      if (settled) return;
      settled = true;
      finish();
    };
    const fail = (message: string) => settle(() => reject(new Error(message)));
    const request = session.request({
      ":method": "POST",
      ":path": `/3/device/${pushToken}`,
      "apns-topic": topic,
      "content-type": "application/json",
    });
    let status = 0;
    let body = "";
    request.setEncoding("utf8");
    request.setTimeout(REQUEST_TIMEOUT_MS, () => {
      fail("APNs request timed out");
      request.close(http2.constants.NGHTTP2_CANCEL);
    });
    request.on("response", (headers) => (status = Number(headers[":status"])));
    request.on("data", (chunk: string) => (body += chunk));
    request.on("end", () => {
      if (status === 0) return fail("APNs closed the request without answering");
      const reason = parseReason(body);
      settle(() => resolve(reason ? { status, reason } : { status }));
    });
    request.on("error", (error) => settle(() => reject(error)));
    // Reset or session gone: "close" may be the only event left.
    request.on("close", () => fail("APNs request closed"));
    request.end("{}");
  });
}

export function connectApns(options: ApnsOptions): ApnsConnection {
  const session = http2.connect(options.origin, options.tls ?? {});
  // Failures surface on each request; keep a session error from crashing the process.
  session.on("error", () => {});
  // A half-open connection to APNs must not hold the background task.
  session.setTimeout(SESSION_IDLE_MS, () => session.destroy());
  return {
    send: (pushToken) => sendOnce(session, options.topic, pushToken),
    close: () => {
      session.close();
      setTimeout(() => session.destroy(), CLOSE_GRACE_MS).unref();
    },
    isClosed: () => session.closed || session.destroyed,
  };
}

/**
 * One connection for a batch of cards, opened on the first push (none for a
 * batch with nothing to push) and opened again if APNs closed it meanwhile.
 */
export function sharedApnsConnection(connect: () => ApnsConnection): ApnsConnection {
  let current: ApnsConnection | null = null;
  const open = (): ApnsConnection => {
    if (!current || current.isClosed()) current = connect();
    return current;
  };
  return {
    send: (pushToken) => open().send(pushToken),
    close: () => current?.close(),
    isClosed: () => current?.isClosed() ?? true,
  };
}

export interface PushOutcome {
  delivered: number;
  /** Tokens to forget: the device removed the pass or the token is dead. */
  gone: string[];
  failed: number;
}

const isGone = (result: ApnsResult): boolean =>
  result.status === 410 ||
  (result.status === 400 && GONE_REASONS.has(result.reason ?? ""));

async function sendSafely(
  connection: ApnsConnection,
  token: string,
): Promise<{ token: string; result: ApnsResult | null }> {
  try {
    return { token, result: await connection.send(token) };
  } catch {
    return { token, result: null };
  }
}

export async function pushPassUpdates(
  pushTokens: readonly string[],
  connection: ApnsConnection,
): Promise<PushOutcome> {
  const results: { token: string; result: ApnsResult | null }[] = [];
  for (let start = 0; start < pushTokens.length; start += MAX_CONCURRENT_PUSHES) {
    const batch = pushTokens.slice(start, start + MAX_CONCURRENT_PUSHES);
    results.push(
      ...(await Promise.all(batch.map((token) => sendSafely(connection, token)))),
    );
  }
  return {
    delivered: results.filter(({ result }) => result?.status === 200).length,
    gone: results
      .filter(({ result }) => result && isGone(result))
      .map(({ token }) => token),
    failed: results.filter(
      ({ result }) => !result || (result.status !== 200 && !isGone(result)),
    ).length,
  };
}

export interface AppleNotifyDeps {
  pushTokens(cardId: string): Promise<string[]>;
  /** Moves the card's `updatedAt`, so Wallet's next fetch sees a change. */
  touch(cardId: string): Promise<void>;
  /** The batch's connection; whoever opened it closes it. */
  connection: ApnsConnection;
  forget(pushTokens: readonly string[]): Promise<void>;
  logError: LogError;
}

export type AppleNotifyResult = "skipped" | "pushed" | "failed";

/** Runs after the response (`after()`): never throws, so the change itself stands. */
export async function notifyAppleDevices(
  cardId: string,
  deps: AppleNotifyDeps,
): Promise<AppleNotifyResult> {
  try {
    const tokens = await deps.pushTokens(cardId);
    if (tokens.length === 0) return "skipped";
    await deps.touch(cardId);
    const outcome = await pushPassUpdates(tokens, deps.connection);
    if (outcome.gone.length > 0) await deps.forget(outcome.gone);
    return "pushed";
  } catch (error: unknown) {
    deps.logError("cards.apple_wallet_push_failed", error, { cardId });
    return "failed";
  }
}
