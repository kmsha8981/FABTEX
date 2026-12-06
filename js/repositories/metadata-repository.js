import { STORE } from "../core/constants.js";
import { runTransaction, requestResult } from "../db/transactions.js";
export const metadataRepository = {
  get(key) { return runTransaction([STORE.META], "readonly", tx => requestResult(tx.objectStore(STORE.META).get(key))); },
  put(key, value) { return runTransaction([STORE.META], "readwrite", tx => tx.objectStore(STORE.META).put({ key, value })); }
};
