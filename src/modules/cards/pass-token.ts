import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Apple Wallet passes carry an `authenticationToken` that the device sends back
 * to the PassKit web service. Every rebuilt pass must carry the same token as
 * the one already installed, so it is derived from the pass serial with a
 * server secret rather than stored (ADR-029). Rotating the secret invalidates
 * the update channel of every installed pass; reissue passes after doing so.
 */

const MIN_SECRET_LENGTH = 32;

export function applePassAuthToken(serial: string, secret: string): string {
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error("The pass token secret must be at least 32 characters.");
  }
  return createHmac("sha256", secret).update(`apple-pass:${serial}`).digest("base64url");
}

/** Constant-time check of the token from an `Authorization: ApplePass <token>` header. */
export function verifyApplePassAuthToken(
  serial: string,
  token: string,
  secret: string,
): boolean {
  const expected = Buffer.from(applePassAuthToken(serial, secret));
  const given = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
