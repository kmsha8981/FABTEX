import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { requireText, requireFiniteNumber, validateRecordEnvelope } from "../js/services/validation-service.js";
import { encryptBytes, decryptBytes, importAesKey, randomBytes, encryptJson, decryptJson } from "../js/services/crypto-service.js";

globalThis.crypto ??= webcrypto;

test("requireText trims valid text and rejects blank values", () => {
  assert.equal(requireText("  Supplier A  ", "Supplier"), "Supplier A");
  assert.throws(() => requireText("  ", "Supplier"), { code: "VALIDATION_FAILED" });
});

test("requireFiniteNumber enforces range and finite values", () => {
  assert.equal(requireFiniteNumber(12.5, "Quantity", { min: 0 }), 12.5);
  assert.throws(() => requireFiniteNumber(Number.NaN, "Quantity"), { code: "VALIDATION_FAILED" });
  assert.throws(() => requireFiniteNumber(-1, "Quantity"), { code: "VALIDATION_FAILED" });
});

test("record envelope validator rejects non-object input", () => {
  assert.equal(validateRecordEnvelope({ id: "abc" }), true);
  assert.throws(() => validateRecordEnvelope(null), { code: "INVALID_RECORD" });
  assert.throws(() => validateRecordEnvelope({ id: 7 }), { code: "INVALID_ID" });
});

test("AES-GCM encrypts and decrypts JSON payloads", async () => {
  const key = await importAesKey(randomBytes(32));
  const value = { id: "synthetic-1", name: "Sample Product", quantity: 12.5 };
  const encrypted = await encryptJson(key, value);
  assert.deepEqual(await decryptJson(key, encrypted), value);
});

test("AES-GCM chunked Base64 handles a large payload", async () => {
  const key = await importAesKey(randomBytes(32));
  const bytes = new Uint8Array(2 * 1024 * 1024 + 37);
  for (let i = 0; i < bytes.length; i++) bytes[i] = i % 251;
  const encrypted = await encryptBytes(key, bytes);
  const restored = await decryptBytes(key, encrypted);
  assert.deepEqual(restored, bytes);
});
