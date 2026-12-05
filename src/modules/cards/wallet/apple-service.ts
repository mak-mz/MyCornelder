import { z } from "zod";
import type { LogError } from "../public-routes";
import {
  type ApplePassCard,
  type ApplePassSettings,
  isPassAuthorised,
} from "./apple-pass";
import { PKPASS_TYPE } from "./apple-route";
import { isForeignKeyViolation } from "@/lib/db-errors";
import { plain } from "./responses";

/**
 * Apple's Wallet web service (`/api/wallet/apple/v1/...`), called by iPhones
 * holding a pass: register for update pushes, list what changed, fetch the
 * current pass, report problems. No session: each pass proves itself with its
 * own token (`isPassAuthorised`).
 */

export interface UpdatedSerial {
  serial: string;
  updatedAt: Date;
}

export interface AppleServiceDeps {
  settings: ApplePassSettings | null;
  findCardBySerial(serial: string): Promise<ApplePassCard | null>;
  /** True when the device was not yet registered for this card. */
  register(cardId: string, deviceId: string, pushToken: string): Promise<boolean>;
  unregister(cardId: string, deviceId: string): Promise<void>;
  /** The device's passes changed after `since` (all of them when null). */
  updatedSerials(deviceId: string, since: Date | null): Promise<UpdatedSerial[]>;
  renderPass(card: ApplePassCard): Promise<Buffer>;
  /** False once this client has used up its budget (see `allowPublicCardRequest`). */
  allow(request: Request): boolean;
  logWarn(message: string, context: Record<string, unknown>): void;
  logError: LogError;
}

export interface DeviceParams {
  deviceId: string;
  passTypeId: string;
}
export interface PassParams {
  passTypeId: string;
  serial: string;
}

const DEVICE_ID = /^[A-Za-z0-9._-]{1,128}$/;
const SERIAL = /^[A-Za-z0-9_-]{1,64}$/;
/** APNs device tokens are hex; anything else never reaches the push URL. */
const registrationBody = z.object({
  pushToken: z.string().regex(/^[0-9a-fA-F]{64,200}$/),
});
const logBody = z.object({ logs: z.array(z.string()) });
const MAX_LOG_LINES = 10;
const MAX_LOG_LENGTH = 300;
const MAX_BODY_BYTES = 64 * 1024;
const MS_PER_SECOND = 1000;

const notFound = () => plain(404, "Not found");
const unauthorised = () => plain(401, "Unauthorized");
const tooMany = () => plain(429, "Too many requests");
const ok = (status = 200) => new Response(null, { status });

function knownPassType(
  passTypeId: string,
  deps: AppleServiceDeps,
): deps is AppleServiceDeps & {
  settings: ApplePassSettings;
} {
  return deps.settings?.config.passTypeId === passTypeId;
}

/** The card behind an authorised pass, or the response that refuses the request. */
async function authorisedCard(
  params: PassParams,
  request: Request,
  deps: AppleServiceDeps,
): Promise<ApplePassCard | Response> {
  if (!knownPassType(params.passTypeId, deps) || !SERIAL.test(params.serial)) {
    return notFound();
  }
  const authorization = request.headers.get("authorization");
  if (!isPassAuthorised(params.serial, authorization, deps.settings.tokenSecret)) {
    return unauthorised();
  }
  // A valid token for a card that no longer exists: answer as for a bad token.
  return (await deps.findCardBySerial(params.serial)) ?? unauthorised();
}

const TOO_LARGE = Symbol("too large");

/** The body as JSON, null when unreadable, or TOO_LARGE past `MAX_BODY_BYTES`. */
async function readJson(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (let next = await reader.read(); !next.done; next = await reader.read()) {
      size += next.value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        return TOO_LARGE;
      }
      chunks.push(next.value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return null;
  }
}

/** Wallet's text, on one line and without terminal escapes. */
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/g;
const cleanLine = (line: string): string =>
  line.slice(0, MAX_LOG_LENGTH).replace(CONTROL_CHARACTERS, " ");

export async function registerDevice(
  params: DeviceParams & PassParams,
  request: Request,
  deps: AppleServiceDeps,
): Promise<Response> {
  if (!DEVICE_ID.test(params.deviceId)) return notFound();
  const card = await authorisedCard(params, request, deps);
  if (card instanceof Response) return card;
  const body = registrationBody.safeParse(await readJson(request));
  if (!body.success) return plain(400, "Bad request");
  try {
    const created = await deps.register(card.id, params.deviceId, body.data.pushToken);
    return ok(created ? 201 : 200);
  } catch (error: unknown) {
    // The card was deleted meanwhile: as for a pass that no longer exists.
    if (isForeignKeyViolation(error)) return unauthorised();
    throw error;
  }
}

export async function unregisterDevice(
  params: DeviceParams & PassParams,
  request: Request,
  deps: AppleServiceDeps,
): Promise<Response> {
  if (!DEVICE_ID.test(params.deviceId)) return notFound();
  const card = await authorisedCard(params, request, deps);
  if (card instanceof Response) return card;
  await deps.unregister(card.id, params.deviceId);
  return ok();
}

/** `passesUpdatedSince` is the `lastUpdated` tag we gave: milliseconds since 1970. */
function parseTag(value: string | null): Date | null {
  if (!value || !/^\d{1,15}$/.test(value)) return null;
  return new Date(Number(value));
}

export async function listUpdatedPasses(
  params: DeviceParams,
  request: Request,
  deps: AppleServiceDeps,
): Promise<Response> {
  if (!knownPassType(params.passTypeId, deps) || !DEVICE_ID.test(params.deviceId)) {
    return notFound();
  }
  const since = parseTag(new URL(request.url).searchParams.get("passesUpdatedSince"));
  const updated = await deps.updatedSerials(params.deviceId, since);
  if (updated.length === 0) return ok(204);
  const lastUpdated = Math.max(...updated.map((pass) => pass.updatedAt.getTime()));
  return Response.json({
    serialNumbers: updated.map((pass) => pass.serial),
    lastUpdated: String(lastUpdated),
  });
}

/** HTTP dates have whole seconds, so compare in seconds. */
function isCurrent(updatedAt: Date, ifModifiedSince: string | null): boolean {
  const since = ifModifiedSince ? Date.parse(ifModifiedSince) : Number.NaN;
  if (Number.isNaN(since)) return false;
  return (
    Math.floor(updatedAt.getTime() / MS_PER_SECOND) <= Math.floor(since / MS_PER_SECOND)
  );
}

export async function latestPass(
  params: PassParams,
  request: Request,
  deps: AppleServiceDeps,
): Promise<Response> {
  if (!deps.allow(request)) return tooMany();
  const card = await authorisedCard(params, request, deps);
  if (card instanceof Response) return card;
  const { updatedAt } = card.record;
  if (isCurrent(updatedAt, request.headers.get("if-modified-since"))) return ok(304);
  try {
    const pkpass = await deps.renderPass(card);
    return new Response(new Uint8Array(pkpass), {
      status: 200,
      headers: {
        "content-type": PKPASS_TYPE,
        "last-modified": updatedAt.toUTCString(),
        "cache-control": "no-store",
      },
    });
  } catch (error: unknown) {
    deps.logError("cards.apple_wallet_pass_failed", error, { cardId: card.id });
    return plain(500, "Pass unavailable");
  }
}

/** Wallet's own problem reports about our passes; kept short, never trusted. */
export async function logMessages(
  request: Request,
  deps: AppleServiceDeps,
): Promise<Response> {
  if (!deps.allow(request)) return tooMany();
  const json = await readJson(request);
  if (json === TOO_LARGE) return plain(413, "Too large");
  const body = logBody.safeParse(json);
  if (body.success && body.data.logs.length > 0) {
    const logs = body.data.logs.slice(0, MAX_LOG_LINES).map(cleanLine);
    deps.logWarn("cards.apple_wallet_device_log", { logs });
  }
  return ok();
}
