import { STORE } from "../core/constants.js";
import { runTransaction, requestResult } from "../db/transactions.js";
import { FabtexError } from "../core/errors.js";

export function createUuid() { return crypto.randomUUID(); }

export async function allocateDisplayId(counterName, prefix, width = 6) {
  if (!/^[A-Z0-9-]+$/.test(counterName) || !/^[A-Z0-9-]+$/.test(prefix)) {
    throw new FabtexError("INVALID_ID_CONFIG", "Invalid display ID configuration.");
  }
  if (!Number.isInteger(width) || width < 1 || width > 12) {
    throw new FabtexError("INVALID_ID_WIDTH", "Display ID width must be between 1 and 12.");
  }
  return runTransaction([STORE.COUNTERS], "readwrite", tx => {
    const store = tx.objectStore(STORE.COUNTERS);
    const request = store.get(counterName);
    return new Promise((resolve, reject) => {
      request.onsuccess = () => {
        try {
          const current = request.result?.value ?? 0;
          if (!Number.isSafeInteger(current) || current < 0 || current >= Number.MAX_SAFE_INTEGER) {
            throw new FabtexError("ID_COUNTER_INVALID", "The display ID counter is invalid or exhausted.");
          }
          const next = current + 1;
          const putRequest = store.put({ name: counterName, value: next });
          putRequest.onsuccess = () => resolve(`${prefix}${String(next).padStart(width, "0")}`);
          putRequest.onerror = () => reject(putRequest.error);
        } catch (error) { reject(error); }
      };
      request.onerror = () => reject(request.error);
    });
  });
}

export async function createOperationId() { return crypto.randomUUID(); }
