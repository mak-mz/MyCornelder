import { createHash } from "node:crypto";
import JSZip from "jszip";
import forge from "node-forge";

/**
 * Packs an Apple Wallet pass: a manifest of every file's SHA-1, a detached
 * PKCS#7 signature of that manifest made with the pass type certificate
 * (with Apple's WWDR intermediate alongside), and a zip of it all.
 */

export interface PassCertificates {
  signerCertPem: string;
  signerKeyPem: string;
  /** Only when the key PEM is encrypted. */
  signerKeyPassphrase?: string;
  wwdrCertPem: string;
}

export type PassFiles = Readonly<Record<string, Buffer>>;

const sha1 = (data: Buffer): string => createHash("sha1").update(data).digest("hex");

export function passManifest(files: PassFiles): string {
  return JSON.stringify(
    Object.fromEntries(Object.entries(files).map(([name, data]) => [name, sha1(data)])),
  );
}

function signerKey(certs: PassCertificates): forge.pki.rsa.PrivateKey {
  const key = certs.signerKeyPassphrase
    ? forge.pki.decryptRsaPrivateKey(certs.signerKeyPem, certs.signerKeyPassphrase)
    : (forge.pki.privateKeyFromPem(certs.signerKeyPem) as forge.pki.rsa.PrivateKey);
  if (!key) throw new Error("Apple pass key could not be read: check the passphrase");
  return key;
}

function assertKeyMatches(
  cert: forge.pki.Certificate,
  key: forge.pki.rsa.PrivateKey,
): void {
  const publicKey = cert.publicKey as forge.pki.rsa.PublicKey;
  if (publicKey.n.compareTo(key.n) !== 0) {
    throw new Error("Apple pass key does not belong to the pass certificate");
  }
}

/** DER bytes of a detached PKCS#7 signature over `manifest`. */
export function signManifest(
  manifest: string,
  certs: PassCertificates,
  now: Date,
): Buffer {
  const cert = forge.pki.certificateFromPem(certs.signerCertPem);
  const key = signerKey(certs);
  assertKeyMatches(cert, key);

  const signed = forge.pkcs7.createSignedData();
  signed.content = forge.util.createBuffer(manifest, "utf8");
  signed.addCertificate(cert);
  signed.addCertificate(forge.pki.certificateFromPem(certs.wwdrCertPem));
  signed.addSigner({
    key,
    certificate: cert,
    digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [
      { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
      { type: forge.pki.oids.messageDigest },
      // forge reads a Date here, though its types say string.
      { type: forge.pki.oids.signingTime, value: now as unknown as string },
    ],
  });
  signed.sign({ detached: true });
  return Buffer.from(forge.asn1.toDer(signed.toAsn1()).getBytes(), "binary");
}

/** The `.pkpass` archive for `files` (pass.json and its images). */
export async function buildPkpass(
  files: PassFiles,
  certs: PassCertificates,
  now: Date,
): Promise<Buffer> {
  const manifest = passManifest(files);
  const signature = signManifest(manifest, certs, now);
  const zip = new JSZip();
  for (const [name, data] of Object.entries(files)) zip.file(name, data);
  zip.file("manifest.json", manifest);
  zip.file("signature", signature);
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
