import { createPrivateKey, sign } from "node:crypto";

const HEADER = { alg: "RS256", typ: "JWT" } as const;

function base64url(value: string | Buffer): string {
  return Buffer.from(value).toString("base64url");
}

/**
 * A compact JWT signed with RSA SHA-256, as Google expects for service-account
 * assertions and "Add to Google Wallet" links. Throws if the key is not a
 * PEM private key.
 */
export function signRs256Jwt(
  claims: Readonly<Record<string, unknown>>,
  privateKeyPem: string,
): string {
  const key = createPrivateKey(privateKeyPem);
  const signingInput = `${base64url(JSON.stringify(HEADER))}.${base64url(JSON.stringify(claims))}`;
  const signature = sign("sha256", Buffer.from(signingInput), key);
  return `${signingInput}.${base64url(signature)}`;
}
