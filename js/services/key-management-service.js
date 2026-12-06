import { CONFIG } from "../config.js";
import { STORE, VAULT_META_KEY } from "../core/constants.js";
import { runTransaction, requestResult } from "../db/transactions.js";
import { derivePasswordKey, randomBytes, encodeBytes, decodeBytes, importAesKey, wrapRawKey, unwrapRawKey } from "./crypto-service.js";
import { FabtexError } from "../core/errors.js";

let activeDataKey = null;
let failedUnlocks = 0;
let nextUnlockAt = 0;

async function saveSecurity(metadata) {
  return runTransaction([STORE.SECURITY], "readwrite", tx => tx.objectStore(STORE.SECURITY).put({ key: VAULT_META_KEY, ...metadata }));
}
export async function getSecurityMetadata() {
  return runTransaction([STORE.SECURITY], "readonly", tx => requestResult(tx.objectStore(STORE.SECURITY).get(VAULT_META_KEY)));
}
export function getActiveDataKey() { return activeDataKey; }
export function lockVault() { activeDataKey = null; }
function createRecoveryKey() { return encodeBytes(randomBytes(CONFIG.recoveryKeyLengthBytes)); }

export async function createVault(password) {
  if (typeof password !== "string" || password.length < 12) throw new FabtexError("WEAK_PASSWORD", "Use an Owner Secret Password with at least 12 characters.");
  if (await getSecurityMetadata()) throw new FabtexError("VAULT_EXISTS", "A local vault is already configured.");
  const rawDek = randomBytes(32);
  const dek = await importAesKey(rawDek, false);
  const passwordSalt = randomBytes(CONFIG.saltLengthBytes);
  const recoverySalt = randomBytes(CONFIG.saltLengthBytes);
  const passwordKek = await derivePasswordKey(password, passwordSalt, CONFIG.pbkdf2Iterations);
  const recoveryKey = createRecoveryKey();
  const recoveryBytes = decodeBytes(recoveryKey);
  const recoveryKek = await derivePasswordKey(encodeBytes(recoveryBytes), recoverySalt, CONFIG.pbkdf2Iterations);
  const passwordWrappedDek = await wrapRawKey(passwordKek, rawDek);
  const recoveryWrappedDek = await wrapRawKey(recoveryKek, rawDek);
  const metadata = {
    algorithm: CONFIG.encryption, keyLength: CONFIG.encryptionKeyLength,
    kdf: "PBKDF2-HMAC-SHA-256", iterations: CONFIG.pbkdf2Iterations,
    passwordSalt: encodeBytes(passwordSalt), recoverySalt: encodeBytes(recoverySalt),
    passwordWrappedDek, recoveryWrappedDek, createdAt: new Date().toISOString(), version: 1
  };
  await saveSecurity(metadata);
  activeDataKey = dek;
  return { recoveryKey };
}
export async function unlockWithPassword(password) {
  enforceDelay();
  const meta = await getSecurityMetadata();
  if (!meta) throw new FabtexError("VAULT_NOT_CONFIGURED", "Set up the local vault first.");
  try {
    const kek = await derivePasswordKey(password, decodeBytes(meta.passwordSalt), meta.iterations);
    const raw = await unwrapRawKey(kek, meta.passwordWrappedDek);
    activeDataKey = await importAesKey(raw, false);
    failedUnlocks = 0; nextUnlockAt = 0;
    return true;
  } catch {
    registerFailure();
    throw new FabtexError("UNLOCK_FAILED", "Password is incorrect or vault metadata is damaged.");
  }
}
export async function unlockWithRecoveryKey(recoveryKey) {
  enforceDelay();
  const meta = await getSecurityMetadata();
  if (!meta) throw new FabtexError("VAULT_NOT_CONFIGURED", "Set up the local vault first.");
  try {
    const normalized = recoveryKey.trim();
    const kek = await derivePasswordKey(encodeBytes(decodeBytes(normalized)), decodeBytes(meta.recoverySalt), meta.iterations);
    const raw = await unwrapRawKey(kek, meta.recoveryWrappedDek);
    activeDataKey = await importAesKey(raw, false);
    failedUnlocks = 0; nextUnlockAt = 0;
    return true;
  } catch {
    registerFailure();
    throw new FabtexError("RECOVERY_FAILED", "Recovery Key is invalid or vault metadata is damaged.");
  }
}
export async function changeOwnerPassword(currentPassword, newPassword) {
  await unlockWithPassword(currentPassword);
  if (newPassword.length < 12) throw new FabtexError("WEAK_PASSWORD", "Use at least 12 characters.");
  const meta = await getSecurityMetadata();
  const rawDek = await unwrapRawKey(
    await derivePasswordKey(currentPassword, decodeBytes(meta.passwordSalt), meta.iterations),
    meta.passwordWrappedDek
  );
  const newSalt = randomBytes(CONFIG.saltLengthBytes);
  const newKek = await derivePasswordKey(newPassword, newSalt, meta.iterations);
  const newWrapped = await wrapRawKey(newKek, rawDek);
  await saveSecurity({ ...meta, passwordSalt: encodeBytes(newSalt), passwordWrappedDek: newWrapped, passwordChangedAt: new Date().toISOString() });
  activeDataKey = await importAesKey(rawDek, false);
}
function enforceDelay() {
  if (Date.now() < nextUnlockAt) throw new FabtexError("TRY_LATER", "Too many failed attempts. Wait before trying again.");
}
function registerFailure() {
  failedUnlocks += 1;
  if (failedUnlocks >= CONFIG.maxUnlockFailuresBeforeDelay) {
    const delaySeconds = Math.min(300, 15 * (failedUnlocks - CONFIG.maxUnlockFailuresBeforeDelay + 1));
    nextUnlockAt = Date.now() + delaySeconds * 1000;
  }
}
