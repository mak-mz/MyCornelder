import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import JSZip from "jszip";
import forge from "node-forge";
import { describe, expect, it } from "vitest";
import { buildPkpass, passManifest } from "./apple-sign";
import { testCertificates } from "./test-certificates";

const FILES = {
  "pass.json": Buffer.from(JSON.stringify({ formatVersion: 1, description: "Cartão" })),
  "icon.png": Buffer.from([1, 2, 3]),
  "icon@2x.png": Buffer.from([4, 5, 6]),
};
const NOW = new Date("2026-12-05T10:00:00Z");

const hasOpenssl = (() => {
  try {
    execFileSync("openssl", ["version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

describe("passManifest", () => {
  it("lists the SHA-1 of every file in the pass", () => {
    const manifest = JSON.parse(passManifest(FILES));
    expect(manifest).toEqual({
      "pass.json": createHash("sha1").update(FILES["pass.json"]).digest("hex"),
      "icon.png": createHash("sha1").update(FILES["icon.png"]).digest("hex"),
      "icon@2x.png": createHash("sha1").update(FILES["icon@2x.png"]).digest("hex"),
    });
  });
});

describe("buildPkpass", () => {
  const certs = testCertificates();

  it("zips the files with the manifest and its signature", async () => {
    const zip = await JSZip.loadAsync(await buildPkpass(FILES, certs, NOW));
    expect(Object.keys(zip.files).sort()).toEqual(
      ["icon.png", "icon@2x.png", "manifest.json", "pass.json", "signature"].sort(),
    );
    const manifest = await zip.file("manifest.json")!.async("string");
    expect(manifest).toBe(passManifest(FILES));
  });

  it("signs with the pass certificate, includes Apple's intermediate and the signing time", async () => {
    const zip = await JSZip.loadAsync(await buildPkpass(FILES, certs, NOW));
    const der = await zip.file("signature")!.async("uint8array");
    const asn1 = forge.asn1.fromDer(
      forge.util.createBuffer(Buffer.from(der).toString("binary")),
    );
    const message = forge.pkcs7.messageFromAsn1(asn1) as forge.pkcs7.PkcsSignedData;
    const subjects = message.certificates.map(
      (cert) => cert.subject.getField("CN").value as string,
    );
    expect(subjects.sort()).toEqual(["Pass Type ID: pass.test", "Test WWDR"]);
    // Detached: the manifest travels next to the signature, not inside it.
    const captured = (message as unknown as { rawCapture: { content?: unknown } })
      .rawCapture;
    expect(captured.content).toBeUndefined();
    expect(Buffer.from(der).toString("binary")).toContain(
      forge.asn1.oidToDer(forge.pki.oids.signingTime).getBytes(),
    );
  });

  it.skipIf(!hasOpenssl)(
    "produces a signature openssl accepts for the manifest",
    async () => {
      const zip = await JSZip.loadAsync(await buildPkpass(FILES, certs, NOW));
      const dir = mkdtempSync(path.join(tmpdir(), "pkpass-"));
      try {
        const manifestPath = path.join(dir, "manifest.json");
        const signaturePath = path.join(dir, "signature");
        writeFileSync(manifestPath, await zip.file("manifest.json")!.async("nodebuffer"));
        writeFileSync(signaturePath, await zip.file("signature")!.async("nodebuffer"));
        const verify = () =>
          execFileSync(
            "openssl",
            [
              "smime",
              "-verify",
              "-binary",
              "-inform",
              "DER",
              "-in",
              signaturePath,
              "-content",
              manifestPath,
              "-noverify",
              "-out",
              path.join(dir, "out"),
            ],
            { stdio: "pipe" },
          );
        expect(verify).not.toThrow();
        writeFileSync(manifestPath, "{}");
        expect(verify).toThrow();
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  );

  it("refuses a key that does not match the certificate", async () => {
    const other = testCertificates();
    await expect(
      buildPkpass(FILES, { ...certs, signerKeyPem: other.signerKeyPem }, NOW),
    ).rejects.toThrow();
  });
});
