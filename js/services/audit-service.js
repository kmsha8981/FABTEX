import { STORE } from "../core/constants.js";
import { runTransaction } from "../db/transactions.js";
import { encryptJson } from "./crypto-service.js";
import { getActiveDataKey } from "./key-management-service.js";
import { FabtexError } from "../core/errors.js";

export async function writeAuditEvent({ recordType = "system", recordId = null, action, actorId = "owner-local", reason = null, details = {} }) {
  const key = getActiveDataKey();
  if (!key) throw new FabtexError("VAULT_LOCKED", "Unlock the vault before writing audit events.");
  if (!action) throw new FabtexError("INVALID_AUDIT_EVENT", "Audit action is required.");
  const id = crypto.randomUUID();
  const timestamp = new Date().toISOString();
  const encrypted = await encryptJson(key, { actorId, reason, details });
  const row = { id, recordType, recordId, action, timestamp, iv: encrypted.iv, ciphertext: encrypted.ciphertext };
  await runTransaction([STORE.AUDIT], "readwrite", tx => tx.objectStore(STORE.AUDIT).add(row));
  return id;
}
