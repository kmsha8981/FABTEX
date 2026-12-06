import { openDatabase } from "./db/database.js";
import { STORE } from "./core/constants.js";
import { runTransaction, requestResult } from "./db/transactions.js";
import { createVault, getSecurityMetadata, getActiveDataKey, unlockWithPassword, unlockWithRecoveryKey, lockVault } from "./services/key-management-service.js";
import { createEncryptedBackup, restoreEncryptedBackup } from "./services/backup-service.js";
import { restoreToTemporaryDatabase, inspectTemporaryDatabase, deleteTemporaryDatabase } from "./services/temporary-restore-service.js";
import { EncryptedRepository } from "./repositories/base-repository.js";
import { writeAuditEvent } from "./services/audit-service.js";
import { CONFIG } from "./config.js";

const $ = id => document.getElementById(id);
const views = ["setup-view", "recovery-view", "unlock-view", "unlocked-view"];
const repository = new EncryptedRepository(getActiveDataKey);
let pendingRecoveryKey = null;

function showStatus(title, message, isError = false) {
  $("app-status").innerHTML = `<h2>${escapeHtml(title)}</h2><p class="${isError ? "warning" : "muted"}">${escapeHtml(message)}</p>`;
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}
function showView(id) {
  views.forEach(view => $(view).classList.toggle("hidden", view !== id));
  $("vault-panel").classList.remove("hidden");
}
function updateAppMode() {
  const installed = window.matchMedia?.("(display-mode: standalone)").matches ||
    window.matchMedia?.("(display-mode: fullscreen)").matches ||
    window.navigator.standalone === true;
  $("app-mode").textContent = installed ? "Installed PWA" : "Browser Mode";
}
function updateConnection() {
  $("connection-status").textContent = navigator.onLine ? "Online · Local mode" : "Offline · Local mode";
}
window.addEventListener("online", updateConnection);
window.addEventListener("offline", updateConnection);
window.addEventListener("pageshow", updateAppMode);
updateConnection();
updateAppMode();

async function refreshStats() {
  const [recordCount, auditCount, schema] = await Promise.all([
    runTransaction([STORE.RECORDS], "readonly", tx => requestResult(tx.objectStore(STORE.RECORDS).count())),
    runTransaction([STORE.AUDIT], "readonly", tx => requestResult(tx.objectStore(STORE.AUDIT).count())),
    runTransaction([STORE.META], "readonly", tx => requestResult(tx.objectStore(STORE.META).get("schema")))
  ]);
  $("record-count").textContent = recordCount;
  $("audit-count").textContent = auditCount;
  $("schema-version").textContent = schema?.value ?? CONFIG.schemaVersion;
}
async function enterUnlocked() {
  showView("unlocked-view");
  $("vault-badge").textContent = "Unlocked";
  $("vault-badge").className = "pill green";
  await refreshStats();
  await refreshTemporaryStatus();
  await writeAuditEvent({ action: "VAULT_UNLOCKED", details: { appVersion: CONFIG.appVersion } });
}
async function initialize() {
  try {
    await openDatabase();
    await runTransaction([STORE.META], "readwrite", tx => tx.objectStore(STORE.META).put({
      key: "schema", value: CONFIG.schemaVersion
    }));
    if (navigator.storage?.persist) {
      try { await navigator.storage.persist(); } catch {}
    }
    const security = await getSecurityMetadata();
    $("vault-panel").classList.remove("hidden");
    if (!security) {
      $("vault-title").textContent = "Create secure local vault";
      showView("setup-view");
      $("vault-badge").textContent = "Not configured";
    } else {
      $("vault-title").textContent = "Unlock secure local vault";
      showView("unlock-view");
      $("vault-badge").textContent = "Locked";
    }
    showStatus("Local database ready", "FABTEX foundation is running on this device. No cloud service is connected.");
  } catch (error) {
    showStatus("Unable to initialize local database", error.message || "Check browser support and storage availability.", true);
  }
}
$("setup-form").addEventListener("submit", async event => {
  event.preventDefault();
  const password = $("owner-password").value;
  if (password !== $("owner-password-confirm").value) {
    showStatus("Password mismatch", "The two password entries do not match.", true); return;
  }
  try {
    const result = await createVault(password);
    pendingRecoveryKey = result.recoveryKey;
    $("recovery-key").textContent = pendingRecoveryKey;
    $("vault-title").textContent = "Save your Recovery Key";
    showView("recovery-view");
    showStatus("Vault created", "Save and verify the one-time Recovery Key before finishing setup.");
  } catch (error) { showStatus("Setup failed", error.message, true); }
});
$("copy-recovery").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(pendingRecoveryKey || ""); $("vault-message").textContent = "Copied. Clear clipboard after safely recording it."; }
  catch { $("vault-message").textContent = "Clipboard unavailable. Select and copy the key manually."; }
});
$("recovery-confirm-form").addEventListener("submit", async event => {
  event.preventDefault();
  if (!$("recovery-check-input").value.trim() || $("recovery-check-input").value.trim() !== pendingRecoveryKey) {
    showStatus("Recovery Key verification failed", "Enter the exact Recovery Key shown above.", true); return;
  }
  pendingRecoveryKey = null;
  $("owner-password").value = ""; $("owner-password-confirm").value = "";
  await enterUnlocked();
  showStatus("Secure vault ready", "Owner setup is complete. Keep the Recovery Key stored securely offline.");
});
$("unlock-form").addEventListener("submit", async event => {
  event.preventDefault();
  try { await unlockWithPassword($("unlock-password").value); $("unlock-password").value = ""; await enterUnlocked(); showStatus("Vault unlocked", "Local encrypted storage is available."); }
  catch (error) { showStatus("Unlock failed", error.message, true); }
});
$("recover-form").addEventListener("submit", async event => {
  event.preventDefault();
  try { await unlockWithRecoveryKey($("unlock-recovery").value); $("unlock-recovery").value = ""; await enterUnlocked(); showStatus("Vault recovered", "Access restored with the Recovery Key. Password reset is not yet included in this prototype; do not use this foundation with real business data."); }
  catch (error) { showStatus("Recovery failed", error.message, true); }
});
$("backup-button").addEventListener("click", async () => {
  try {
    const filename = await createEncryptedBackup();
    $("vault-message").textContent = `Encrypted backup exported: ${filename}`;
  } catch (error) { $("vault-message").textContent = `Backup failed: ${error.message}`; }
});
$("backup-validate-form").addEventListener("submit", async event => {
  event.preventDefault();
  const file = $("backup-file").files?.[0];
  const credential = $("backup-credential").value;
  const credentialType = $("backup-credential-type").value;
  const result = $("backup-validation-result");
  result.textContent = "";
  if (!file) { result.textContent = "Choose a .fabtex backup file first."; return; }
  if (!file.name.toLowerCase().endsWith(".fabtex")) { result.textContent = "Select a file with the .fabtex extension."; return; }
  if (!credential) { result.textContent = "Enter the selected backup credential."; return; }
  const submit = $("backup-validate-button");
  submit.disabled = true;
  submit.textContent = "Validating…";
  try {
    const validation = await restoreEncryptedBackup(file, credential, credentialType);
    const totalRecords = Object.values(validation.storeCounts).reduce((sum, count) => sum + count, 0);
    result.textContent = `Backup integrity verified. Created: ${validation.createdAt || "Unknown"}. Schema: ${validation.schemaVersion || "Unknown"}. Store entries checked: ${totalRecords}. Current database was not changed.`;
    result.className = "small success-text";
  } catch {
    result.textContent = "Backup validation failed. The file may be damaged, unsupported, or the credential may be incorrect.";
    result.className = "small warning";
  } finally {
    $("backup-credential").value = "";
    submit.disabled = false;
    submit.textContent = "Validate backup";
  }
});
$("lock-button").addEventListener("click", async () => {
  try { await writeAuditEvent({ action: "VAULT_LOCKED" }); } catch {}
  lockVault();
  $("backup-credential").value = "";
  $("backup-file").value = "";
  $("temporary-restore-credential").value = "";
  $("temporary-restore-file").value = "";
  $("backup-validation-result").textContent = "";
  showView("unlock-view");
  $("vault-title").textContent = "Unlock secure local vault";
  $("vault-badge").textContent = "Locked";
  showStatus("Vault locked", "Encrypted records are unavailable until the vault is unlocked again.");
});


async function refreshTemporaryStatus() {
  const el=$("temporary-restore-status"); if(!el) return;
  try { const s=await inspectTemporaryDatabase(); el.textContent=!s.supported?"This browser cannot list databases; persistence inspection is unavailable.":!s.exists?"No temporary restore database exists.":`Temporary database found. Store entries: ${s.total}. Active FABTEX database is separate.`; }
  catch { el.textContent="Could not inspect temporary test data."; }
}
$("temporary-restore-form").addEventListener("submit",async event=>{
  event.preventDefault();
  const file=$("temporary-restore-file").files?.[0], credential=$("temporary-restore-credential").value;
  const type=$("temporary-restore-type").value, button=$("temporary-restore-button"), out=$("temporary-restore-result");
  out.textContent="";
  if(!file||!file.name.toLowerCase().endsWith(".fabtex")){out.textContent="Select a valid .fabtex file.";return;}
  button.disabled=true;button.textContent="Restoring…";
  try {const r=await restoreToTemporaryDatabase(file,credential,type);out.textContent=`Temporary restore verified. Created: ${r.createdAt||"Unknown"}. Schema: ${r.schemaVersion}. Store entries: ${r.total}. Active database was not changed.`;out.className="small success-text";await refreshTemporaryStatus();}
  catch(e){out.textContent=e.message||"Temporary restore failed. Active database was not changed.";out.className="small warning";}
  finally{$("temporary-restore-credential").value="";button.disabled=false;button.textContent="Restore to temporary database";}
});
$("check-temporary-restore").addEventListener("click",refreshTemporaryStatus);
$("delete-temporary-restore").addEventListener("click",async()=>{
  if(!window.confirm("Delete only the isolated temporary restore-test database? The active FABTEX database will not be changed."))return;
  try{await deleteTemporaryDatabase();$("temporary-restore-status").textContent="Temporary test database deleted. Active database was not changed.";$("temporary-restore-result").textContent="";}
  catch(e){$("temporary-restore-status").textContent=e.message||"Could not delete temporary test data.";}
});

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("./service-worker.js").catch(() => {}));
}
initialize();
