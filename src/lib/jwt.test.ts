import { generateKeyPairSync, verify } from "node:crypto";
import { describe, expect, it } from "vitest";
import { signRs256Jwt } from "./jwt";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const PRIVATE_PEM = privateKey.export({ type: "pkcs8", format: "pem" }).toString();

function decodePart(part: string): unknown {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
}

describe("signRs256Jwt", () => {
  it("writes an RS256 header, the claims, and a signature the public key verifies", () => {
    const claims = { iss: "wallet@example.iam.gserviceaccount.com", aud: "google", n: 1 };
    const token = signRs256Jwt(claims, PRIVATE_PEM);
    const [header, payload, signature] = token.split(".");

    expect(decodePart(header)).toEqual({ alg: "RS256", typ: "JWT" });
    expect(decodePart(payload)).toEqual(claims);
    const valid = verify(
      "sha256",
      Buffer.from(`${header}.${payload}`),
      publicKey,
      Buffer.from(signature, "base64url"),
    );
    expect(valid).toBe(true);
  });

  it("uses URL-safe base64 without padding", () => {
    const token = signRs256Jwt({ text: "çãé?>>" }, PRIVATE_PEM);
    expect(token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  });

  it("refuses a key that is not a private key", () => {
    expect(() => signRs256Jwt({}, "not a key")).toThrow();
  });
});
