import { STORE } from "../core/constants.js";

export function createSchema(db) {
  if (!db.objectStoreNames.contains(STORE.META)) db.createObjectStore(STORE.META, { keyPath: "key" });
  if (!db.objectStoreNames.contains(STORE.COUNTERS)) db.createObjectStore(STORE.COUNTERS, { keyPath: "name" });
  if (!db.objectStoreNames.contains(STORE.AUDIT)) {
    const s = db.createObjectStore(STORE.AUDIT, { keyPath: "id" });
    s.createIndex("byTimestamp", "timestamp");
    s.createIndex("byRecordId", "recordId");
    s.createIndex("byAction", "action");
  }
  if (!db.objectStoreNames.contains(STORE.SECURITY)) db.createObjectStore(STORE.SECURITY, { keyPath: "key" });
  if (!db.objectStoreNames.contains(STORE.BACKUPS)) db.createObjectStore(STORE.BACKUPS, { keyPath: "id" });
  if (!db.objectStoreNames.contains(STORE.DIAGNOSTICS)) {
    const s = db.createObjectStore(STORE.DIAGNOSTICS, { keyPath: "id" });
    s.createIndex("byTimestamp", "timestamp");
  }
  if (!db.objectStoreNames.contains(STORE.RECORDS)) {
    const s = db.createObjectStore(STORE.RECORDS, { keyPath: "id" });
    s.createIndex("byRecordType", "recordType");
    s.createIndex("byUpdatedAt", "updatedAt");
    s.createIndex("byTypeAndUpdatedAt", ["recordType", "updatedAt"]);
  }
}
