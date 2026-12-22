// @vitest-environment node
import { beforeAll, expect, it } from "vitest";
import { createSignedPdfFixture } from "../fixtures/signed-pdf";
import {
  readSignedBytes,
  verifyPdfSignatures,
} from "@/lib/pdf/verify-signatures";

let signed: Uint8Array;

beforeAll(async () => {
  signed = await createSignedPdfFixture();
}, 20000);

it("verifies an actual CMS-signed PDF and returns signer information", async () => {
  const results = await verifyPdfSignatures(
    signed,
    new AbortController().signal,
    () => {},
  );
  expect(results).toHaveLength(1);
  expect(results[0]).toMatchObject({
    field: "Signature1",
    status: "verified",
    coverage: "whole-file",
    laterBytes: 0,
    signers: [{ subject: "CN=PDFForge test signer" }],
  });
});

it("detects changed signed bytes and distinguishes later unsigned data", async () => {
  const changed = Buffer.from(signed);
  // Change an unimportant byte in the PDF header without breaking its parser.
  changed[changed.indexOf("%PDF-") + 7] = 54;
  const tampered = await verifyPdfSignatures(
    new Uint8Array(changed),
    new AbortController().signal,
    () => {},
  );
  expect(tampered[0].status).toBe("invalid");
  const appended = new Uint8Array(
    Buffer.concat([Buffer.from(signed), Buffer.from("\n% Later data\n")]),
  );
  const later = await verifyPdfSignatures(
    appended,
    new AbortController().signal,
    () => {},
  );
  expect(later[0]).toMatchObject({
    status: "verified",
    coverage: "earlier-revision",
    laterBytes: 14,
  });
});

it("rejects excluded gaps containing anything except the signature token", () => {
  const bytes = new TextEncoder().encode("/Contents <0102> extra %%EOF");
  expect(() =>
    readSignedBytes(bytes, [0, 10, 17, bytes.length - 17], Uint8Array.of(1, 2)),
  ).toThrow();
});
