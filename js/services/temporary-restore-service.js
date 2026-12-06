import { CONFIG } from "../config.js";
import { STORE } from "../core/constants.js";
import { decodeBytes, encodeBytes, derivePasswordKey, unwrapRawKey, importAesKey, decryptBytes, bytesToText } from "./crypto-service.js";

const DB_NAME = "fabtex_restore_test_v1";
const NAMES = Object.values(STORE);

async function readPayload(file, credential, credentialType) {
  const archive = JSON.parse(await file.text());
  if (archive.format !== "FABTEX-VAULT-BACKUP" || archive.version !== 1 || !archive.security || !archive.encryptedPayload)
    throw new Error("Unsupported FABTEX backup file.");
  if (!Number.isSafeInteger(archive.security.iterations) || archive.security.iterations < 1 || archive.security.iterations > 1000000)
    throw new Error("Backup key-derivation settings are invalid.");
  const sec = archive.security;
  const recovery = credentialType === "recovery";
  if (!["password", "recovery"].includes(credentialType)) throw new Error("Unsupported credential type.");
  const salt = decodeBytes(recovery ? sec.recoverySalt : sec.passwordSalt);
  const input = recovery ? encodeBytes(decodeBytes(credential.trim())) : credential;
  const kek = await derivePasswordKey(input, salt, sec.iterations);
  const raw = await unwrapRawKey(kek, recovery ? sec.recoveryWrappedDek : sec.passwordWrappedDek);
  const dek = await importAesKey(raw, false);
  const payload = JSON.parse(bytesToText(await decryptBytes(dek, archive.encryptedPayload)));
  if (payload.format !== "FABTEX-ENCRYPTED-BACKUP" || payload.schemaVersion !== CONFIG.schemaVersion || !payload.stores)
    throw new Error("Backup payload or schema version is not supported by this test utility.");
  for (const name of NAMES) if (!Array.isArray(payload.stores[name])) throw new Error("Backup store structure is invalid.");
  return payload;
}
function openTestDb() {
  if (DB_NAME === CONFIG.databaseName) throw new Error("Refusing to open the active FABTEX database as a test database.");
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE.META)) db.createObjectStore(STORE.META, { keyPath: "key" });
      if (!db.objectStoreNames.contains(STORE.COUNTERS)) db.createObjectStore(STORE.COUNTERS, { keyPath: "name" });
      if (!db.objectStoreNames.contains(STORE.AUDIT)) { const s=db.createObjectStore(STORE.AUDIT,{keyPath:"id"}); s.createIndex("byTimestamp","timestamp"); s.createIndex("byRecordId","recordId"); s.createIndex("byAction","action"); }
      if (!db.objectStoreNames.contains(STORE.SECURITY)) db.createObjectStore(STORE.SECURITY,{keyPath:"key"});
      if (!db.objectStoreNames.contains(STORE.BACKUPS)) db.createObjectStore(STORE.BACKUPS,{keyPath:"id"});
      if (!db.objectStoreNames.contains(STORE.DIAGNOSTICS)) { const s=db.createObjectStore(STORE.DIAGNOSTICS,{keyPath:"id"}); s.createIndex("byTimestamp","timestamp"); }
      if (!db.objectStoreNames.contains(STORE.RECORDS)) { const s=db.createObjectStore(STORE.RECORDS,{keyPath:"id"}); s.createIndex("byRecordType","recordType"); s.createIndex("byUpdatedAt","updatedAt"); s.createIndex("byTypeAndUpdatedAt",["recordType","updatedAt"]); }
    };
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(new Error("Close other FABTEX restore-test tabs and retry."));
  });
}
function done(tx) {
  return new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error("Temporary restore failed."));tx.onabort=()=>reject(tx.error||new Error("Temporary restore was cancelled."));});
}
async function countStores(db) {
  const tx=db.transaction(NAMES,"readonly"), finished=done(tx), counts={};
  await Promise.all(NAMES.map(name=>new Promise((resolve,reject)=>{const r=tx.objectStore(name).count();r.onsuccess=()=>{counts[name]=r.result;resolve();};r.onerror=()=>reject(r.error);})));
  await finished;
  return counts;
}
export async function restoreToTemporaryDatabase(file, credential, credentialType) {
  if (!credential) throw new Error("Enter the selected backup credential.");
  const payload=await readPayload(file,credential,credentialType);
  const db=await openTestDb();
  try {
    const tx=db.transaction(NAMES,"readwrite"), finished=done(tx);
    for(const name of NAMES){const store=tx.objectStore(name);store.clear();for(const item of payload.stores[name])store.put(item);}
    await finished;
    const counts=await countStores(db);
    const expected=NAMES.reduce((sum,name)=>sum+payload.stores[name].length,0);
    const actual=Object.values(counts).reduce((sum,n)=>sum+n,0);
    if(expected!==actual) throw new Error("Restored entry count does not match the backup.");
    return {createdAt:payload.createdAt,schemaVersion:payload.schemaVersion,counts,total:actual};
  } finally { db.close(); }
}
export async function inspectTemporaryDatabase() {
  if(typeof indexedDB.databases!=="function") return {supported:false,exists:false};
  const all=await indexedDB.databases();
  if(!all.some(item=>item.name===DB_NAME)) return {supported:true,exists:false,total:0};
  const db=await openTestDb();
  try {const counts=await countStores(db);return {supported:true,exists:true,counts,total:Object.values(counts).reduce((s,n)=>s+n,0)};}
  finally {db.close();}
}
export async function deleteTemporaryDatabase() {
  if(DB_NAME===CONFIG.databaseName) throw new Error("Refusing to delete the active database.");
  await new Promise((resolve,reject)=>{const r=indexedDB.deleteDatabase(DB_NAME);r.onsuccess=resolve;r.onerror=()=>reject(r.error);r.onblocked=()=>reject(new Error("Close other restore-test tabs before deleting temporary test data."));});
}
