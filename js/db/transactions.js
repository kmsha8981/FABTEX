import { openDatabase } from "./database.js";
import { FabtexError } from "../core/errors.js";

/**
 * Runs work in one IndexedDB transaction. `work` must enqueue all IDB requests
 * synchronously before returning. It may return a Promise that resolves from
 * those already-enqueued requests; the wrapper still waits for transaction
 * completion before reporting success.
 */
export async function runTransaction(storeNames, mode, work) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    let workResult;
    let workSettled = false;
    let transactionFinished = false;
    let settled = false;
    let workError = null;
    let tx;

    const fail = error => {
      if (settled) return;
      settled = true;
      reject(error || new FabtexError("TRANSACTION_FAILED", "Database transaction failed."));
    };

    try {
      tx = db.transaction(storeNames, mode);
      tx.oncomplete = async () => {
        transactionFinished = true;
        try {
          const value = await workResult;
          workSettled = true;
          if (!settled) { settled = true; resolve(value); }
        } catch (error) {
          fail(error);
        }
      };
      tx.onerror = () => fail(tx.error || workError || new FabtexError("TRANSACTION_FAILED", "Database transaction failed."));
      tx.onabort = () => fail(workError || tx.error || new FabtexError("TRANSACTION_ABORTED", "Database transaction was cancelled."));

      try {
        workResult = work(tx);
        // Observe asynchronous callback failures without letting them become
        // unhandled rejections. IDB requests must already have been queued.
        Promise.resolve(workResult).catch(error => {
          workError = error;
          if (!transactionFinished) {
            try { tx.abort(); } catch { fail(error); }
          } else {
            fail(error);
          }
        });
      } catch (error) {
        workError = error;
        try { tx.abort(); } catch { fail(error); }
      }
    } catch (error) {
      fail(error);
    }
  });
}

export function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new FabtexError("REQUEST_FAILED", "Database request failed."));
  });
}
