import { STORE } from "../core/constants.js";
import { runTransaction } from "../db/transactions.js";
export async function recordDiagnostic(level, code, message) {
  const safeMessage = String(message || "").slice(0, 300);
  await runTransaction([STORE.DIAGNOSTICS], "readwrite", tx => tx.objectStore(STORE.DIAGNOSTICS).add({
    id: crypto.randomUUID(), timestamp: new Date().toISOString(), level, code, message: safeMessage
  }));
}
