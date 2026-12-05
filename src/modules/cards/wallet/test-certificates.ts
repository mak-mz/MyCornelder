import { generateKeyPairSync } from "node:crypto";
import forge from "node-forge";
import type { PassCertificates } from "./apple-sign";

/**
 * Test only: a throw-away CA standing in for Apple's WWDR intermediate, and a
 * pass certificate it signed, so packing and signing run without Apple's.
 */
export function testCertificates(): PassCertificates {
  const rsaPair = () => generateKeyPairSync("rsa", { modulusLength: 2048 });
  const caPair = rsaPair();
  const signerPair = rsaPair();
  const caKey = forge.pki.privateKeyFromPem(
    caPair.privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
  );
  const toForgePublic = (key: typeof caPair.publicKey) =>
    forge.pki.publicKeyFromPem(key.export({ type: "spki", format: "pem" }).toString());

  const certificate = (
    subject: string,
    publicKey: forge.pki.PublicKey,
    serial: string,
  ): forge.pki.Certificate => {
    const cert = forge.pki.createCertificate();
    cert.publicKey = publicKey;
    cert.serialNumber = serial;
    cert.validity.notBefore = new Date("2026-01-01T00:00:00Z");
    cert.validity.notAfter = new Date("2030-01-01T00:00:00Z");
    cert.setSubject([{ name: "commonName", value: subject }]);
    cert.setIssuer([{ name: "commonName", value: "Test WWDR" }]);
    cert.sign(caKey, forge.md.sha256.create());
    return cert;
  };
  const ca = certificate("Test WWDR", toForgePublic(caPair.publicKey), "01");
  const signer = certificate(
    "Pass Type ID: pass.test",
    toForgePublic(signerPair.publicKey),
    "02",
  );
  return {
    signerCertPem: forge.pki.certificateToPem(signer),
    signerKeyPem: signerPair.privateKey
      .export({ type: "pkcs8", format: "pem" })
      .toString(),
    wwdrCertPem: forge.pki.certificateToPem(ca),
  };
}
