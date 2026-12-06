import { STORE } from "../core/constants.js";
import { runTransaction, requestResult } from "../db/transactions.js";
import { encryptJson, decryptJson } from "../services/crypto-service.js";
import { FabtexError } from "../core/errors.js";

export class EncryptedRepository {
  constructor(getKey) { this.getKey = getKey; }

  async add(recordType, value) {
    if (!recordType || !value || typeof value !== "object" || Array.isArray(value)) {
      throw new FabtexError("INVALID_RECORD", "A record type and object value are required.");
    }
    const id = value.id || crypto.randomUUID();
    const now = new Date().toISOString();
    const key = this.getKey();
    if (!key) throw new FabtexError("VAULT_LOCKED", "Unlock the local vault before saving records.");
    const encrypted = await encryptJson(key, { ...value, id });
    const envelope = {
      id, recordType, createdAt: value.createdAt || now, updatedAt: now,
      revision: 1, iv: encrypted.iv, ciphertext: encrypted.ciphertext
    };
    await runTransaction([STORE.RECORDS], "readwrite", tx => tx.objectStore(STORE.RECORDS).add(envelope));
    return id;
  }

  async getById(id) {
    const key = this.getKey();
    if (!key) throw new FabtexError("VAULT_LOCKED", "Unlock the local vault before reading records.");
    const envelope = await runTransaction([STORE.RECORDS], "readonly", tx => requestResult(tx.objectStore(STORE.RECORDS).get(id)));
    if (!envelope) return null;
    return decryptJson(key, envelope);
  }

  async listByType(recordType, { limit = 50 } = {}) {
    const key = this.getKey();
    if (!key) throw new FabtexError("VAULT_LOCKED", "Unlock the local vault before reading records.");
    if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
      throw new FabtexError("INVALID_LIMIT", "List limit must be between 1 and 1000.");
    }
    const rows = await runTransaction([STORE.RECORDS], "readonly", tx =>
      requestResult(tx.objectStore(STORE.RECORDS).index("byRecordType").getAll(recordType, limit)));
    const result = [];
    for (const row of rows) result.push(await decryptJson(key, row));
    return result;
  }

  async update(recordType, id, value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new FabtexError("INVALID_RECORD", "An object value is required.");
    }
    const key = this.getKey();
    if (!key) throw new FabtexError("VAULT_LOCKED", "Unlock the local vault before updating records.");

    // Prepare encryption outside the transaction, then compare the original
    // revision inside the write transaction. A competing update is rejected
    // instead of silently overwriting newer data.
    const existing = await runTransaction([STORE.RECORDS], "readonly", tx =>
      requestResult(tx.objectStore(STORE.RECORDS).get(id)));
    if (!existing || existing.recordType !== recordType) {
      throw new FabtexError("RECORD_NOT_FOUND", "The requested record was not found.");
    }
    const encrypted = await encryptJson(key, { ...value, id });
    const expectedRevision = existing.revision ?? 1;
    const envelope = {
      ...existing, updatedAt: new Date().toISOString(), revision: expectedRevision + 1,
      iv: encrypted.iv, ciphertext: encrypted.ciphertext
    };

    await runTransaction([STORE.RECORDS], "readwrite", tx => {
      const store = tx.objectStore(STORE.RECORDS);
      const request = store.get(id);
      return new Promise((resolve, reject) => {
        request.onsuccess = () => {
          const current = request.result;
          if (!current || current.recordType !== recordType || (current.revision ?? 1) !== expectedRevision) {
            reject(new FabtexError("RECORD_UPDATE_CONFLICT", "This record changed elsewhere. Reload it before trying again."));
            try { tx.abort(); } catch {}
            return;
          }
          const putRequest = store.put(envelope);
          putRequest.onsuccess = () => resolve(id);
          putRequest.onerror = () => reject(putRequest.error);
        };
        request.onerror = () => reject(request.error);
      });
    });
    return id;
  }

  async count() {
    return runTransaction([STORE.RECORDS], "readonly", tx => requestResult(tx.objectStore(STORE.RECORDS).count()));
  }
}
