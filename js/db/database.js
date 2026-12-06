import { CONFIG } from "../config.js";
import { runUpgrade } from "./migrations.js";
import { FabtexError } from "../core/errors.js";

let connectionPromise;
export function openDatabase() {
  if (connectionPromise) return connectionPromise;
  connectionPromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in globalThis)) {
      reject(new FabtexError("INDEXEDDB_UNAVAILABLE", "This browser does not support IndexedDB."));
      connectionPromise = null;
      return;
    }
    const request = indexedDB.open(CONFIG.databaseName, CONFIG.schemaVersion);
    request.onupgradeneeded = event => {
      try { runUpgrade(request.result, event.oldVersion, event.newVersion, request.transaction); }
      catch (error) { request.transaction.abort(); reject(error); }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); connectionPromise = null; };
      resolve(db);
    };
    request.onerror = () => { connectionPromise = null; reject(request.error); };
    request.onblocked = () => reject(new FabtexError("DATABASE_BLOCKED", "Close other FABTEX tabs and try again."));
  });
  return connectionPromise;
}
export async function closeDatabase() {
  if (!connectionPromise) return;
  try { (await connectionPromise).close(); } finally { connectionPromise = null; }
}
