import { CONFIG } from "../config.js";
import { STORE } from "../core/constants.js";
import { openDatabase } from "../db/database.js";
import { runTransaction, requestResult } from "../db/transactions.js";
import { encryptBytes, decryptBytes, encodeBytes, decodeBytes, derivePasswordKey, unwrapRawKey, importAesKey, randomBytes, textToBytes, bytesToText } from "./crypto-service.js";
import { getSecurityMetadata, getActiveDataKey, unlockWithPassword, unlockWithRecoveryKey } from "./key-management-service.js";
import { FabtexError } from "../core/errors.js";

const BACKUP_STORES = Object.values(STORE);
async function readAllStores() {
  const db = await openDatabase();
  const tx = db.transaction(BACKUP_STORES, "readonly");
  const result = {};
  await Promise.all(BACKUP_STORES.map(name => new Promise((resolve, reject) => {
    const req = tx.objectStore(name).getAll();
    req.onsuccess = () => { result[name] = req.result; resolve(); };
    req.onerror = () => reject(req.error);
  })));
  return result;
}
export async function createEncryptedBackup() {
  const dek = getActiveDataKey();
  if (!dek) throw new FabtexError("VAULT_LOCKED", "Unlock the vault before creating a backup.");
  const security = await getSecurityMetadata();
  const payload = {
    format: "FABTEX-ENCRYPTED-BACKUP", version: 1, appVersion: CONFIG.appVersion,
    createdAt: new Date().toISOString(), schemaVersion: CONFIG.schemaVersion,
    stores: await readAllStores()
  };
  const encrypted = await encryptBytes(dek, textToBytes(JSON.stringify(payload)));
  const archive = {
    format: "FABTEX-VAULT-BACKUP", version: 1,
    security: {
      algorithm: security.algorithm, keyLength: security.keyLength, kdf: security.kdf,
      iterations: security.iterations, passwordSalt: security.passwordSalt,
      recoverySalt: security.recoverySalt, passwordWrappedDek: security.passwordWrappedDek,
      recoveryWrappedDek: security.recoveryWrappedDek, version: security.version
    },
    encryptedPayload: encrypted
  };
  const blob = new Blob([JSON.stringify(archive)], { type: "application/vnd.fabtex.backup+json" });
  const filename = `FABTEX_Backup_${new Date().toISOString().replace(/[:.]/g, "-")}.fabtex`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = filename; link.click();
  URL.revokeObjectURL(url);
  await runTransaction([STORE.BACKUPS], "readwrite", tx => tx.objectStore(STORE.BACKUPS).add({
    id: crypto.randomUUID(), createdAt: payload.createdAt, filename, result: "Exported", schemaVersion: CONFIG.schemaVersion
  }));
  return filename;
}
export async function inspectEncryptedBackup(file) {
  const archive = JSON.parse(await file.text());
  if (archive.format !== "FABTEX-VAULT-BACKUP" || archive.version !== 1 || !archive.security || !archive.encryptedPayload)
    throw new FabtexError("INVALID_BACKUP", "This file is not a supported FABTEX backup.");
  return { archive, createdAt: "Encrypted backup", schemaVersion: "Encrypted" };
}
export async function restoreEncryptedBackup(file, credential, credentialType = "password") {
  const { archive } = await inspectEncryptedBackup(file);
  const sec = archive.security;
  let rawDek;
  if (credentialType === "recovery") {
    const kek = await derivePasswordKey(encodeBytes(decodeBytes(credential.trim())), decodeBytes(sec.recoverySalt), sec.iterations);
    rawDek = await unwrapRawKey(kek, sec.recoveryWrappedDek);
  } else {
    const kek = await derivePasswordKey(credential, decodeBytes(sec.passwordSalt), sec.iterations);
    rawDek = await unwrapRawKey(kek, sec.passwordWrappedDek);
  }
  const dek = await importAesKey(rawDek, false);
  const plain = bytesToText(await decryptBytes(dek, archive.encryptedPayload));
  const payload = JSON.parse(plain);
  if (payload.format !== "FABTEX-ENCRYPTED-BACKUP" || !payload.stores) throw new FabtexError("INVALID_BACKUP_PAYLOAD", "Backup payload validation failed.");
  // Full staging/atomic database replacement is intentionally deferred until restore UI and migration tests are implemented.
  // This function validates and decrypts only; it does not overwrite the current database.
  return { valid: true, createdAt: payload.createdAt, schemaVersion: payload.schemaVersion, stores: payload.stores, dek };
}
