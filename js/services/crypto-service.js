const encoder = new TextEncoder();
const decoder = new TextDecoder();
const toBase64 = bytes => {
  const data = new Uint8Array(bytes);
  // Chunk conversion avoids argument/stack limits for larger backup payloads.
  const chunkSize = 0x8000;
  let binary = "";
  for (let offset = 0; offset < data.length; offset += chunkSize) {
    binary += String.fromCharCode(...data.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
};
const fromBase64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
export const randomBytes = length => crypto.getRandomValues(new Uint8Array(length));
export const encodeBytes = toBase64;
export const decodeBytes = fromBase64;

export async function derivePasswordKey(password, salt, iterations) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function importAesKey(raw, extractable = false) {
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, extractable, ["encrypt", "decrypt"]);
}
export async function encryptBytes(key, bytes) {
  const iv = randomBytes(12);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes);
  return { iv: toBase64(iv), ciphertext: toBase64(ciphertext) };
}
export async function decryptBytes(key, envelope) {
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(envelope.iv) }, key, fromBase64(envelope.ciphertext));
  return new Uint8Array(plain);
}
export async function encryptJson(key, value) {
  return encryptBytes(key, encoder.encode(JSON.stringify(value)));
}
export async function decryptJson(key, envelope) {
  return JSON.parse(decoder.decode(await decryptBytes(key, envelope)));
}
export async function wrapRawKey(kek, rawKey) { return encryptBytes(kek, rawKey); }
export async function unwrapRawKey(kek, envelope) { return decryptBytes(kek, envelope); }
export function bytesToText(bytes) { return decoder.decode(bytes); }
export function textToBytes(text) { return encoder.encode(text); }
