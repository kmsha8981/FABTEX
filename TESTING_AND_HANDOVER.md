# STEP 6 – Offline Technical Foundation V0.2

## Included
- PWA shell, manifest and FABTEX SVG app icon
- Service Worker app-shell caching; business data remains in IndexedDB
- IndexedDB initialization and schema versioning
- Encrypted generic-record repository foundation
- UUID and local sequential display-ID service
- Validation utilities
- Encrypted audit-event foundation
- AES-GCM/PBKDF2 key management and one-time Recovery Key
- Encrypted backup export and backup decryption/validation (not database restore)
- Browser Mode / Installed PWA Mode indicator
- Automated Node tests and static project checker

## Automated checks executed in this environment
- Original V0.2 checks: 23 JavaScript syntax checks, manifest JSON parse, Service Worker precache asset check (25 assets), and `npm test` (5 passed).
- The checks above do not simulate a real browser, IndexedDB transaction scheduling, Android PWA installation, or Xiaomi Pad 6 performance.

## Backup Integrity Test UI – V0.1 (approval-gated test branch)
- Added a local-only .fabtex file picker and credential-type selector (Owner Secret Password or Recovery Key).
- Validation uses the existing AES-GCM/PBKDF2 decryption path and validates the expected archive/payload/store structure.
- The UI reports pass/fail and aggregate store-entry count only; it does not display decrypted records, credential values, or key material.
- The validation service returns metadata and store counts only; it no longer returns decrypted store contents or the data-encryption key to the caller.
- The credential field is cleared after each attempt and when the vault is locked.
- This is validation/decryption only. It does NOT restore, merge, or overwrite IndexedDB.
- Changes are isolated on branch `test/backup-integrity-ui-v0.1`; main is not changed.

## Temporary Restore Test UI – V0.1 (approval-gated test branch)
- Adds a separate IndexedDB database named `fabtex_restore_test_v1`, distinct from the active `fabtex_local` database.
- Decrypts and validates the selected backup, then writes all expected stores only into the isolated test database.
- Compares restored aggregate entry counts with the decrypted backup.
- Provides a database inspection action to check whether test entries persist after app reload.
- Provides an explicit cleanup action that deletes only the temporary test database.
- Supports the current schema version only; no schema migration is attempted.
- This is a test utility, not a production restore, merge, rollback, or recovery workflow. Use synthetic test data only.
- The active FABTEX database is not opened for writing by the temporary restore service.

## Important limitations – not production-ready
1. This is a technical foundation prototype, not a complete ERP.
2. Purchase, Product, Barcode, Stock, Sales, Supplier, Customer, and Reports modules are not included.
3. No Staff account/login or full role/permission UI is included.
4. Backup validation/decryption does NOT replace the active database. Safe staging restore and rollback remain to be implemented and tested.
5. Recovery Key unlock works, but the user-facing password-reset/re-wrap workflow after recovery remains incomplete.
6. The PBKDF2 iteration count is a starting value. Benchmark on Xiaomi Pad 6 before production use.
7. IndexedDB data and local encryption cannot protect against a person controlling an already-unlocked device/browser profile.
8. Browser Mode and Installed PWA Mode storage must be tested on target browsers; do not assume their local databases are shared.
9. The PWA must be served from HTTPS or localhost; opening index.html directly with file:// does not provide Service Worker support.
10. No Firebase, Google Drive, or cloud sync is connected.
11. Real-browser concurrency, audit, storage-failure, and restore tests remain pending.

## Xiaomi Pad 6 test checklist
- [x] First load and IndexedDB initialization (user-confirmed)
- [x] Create Owner vault with synthetic test password (user-confirmed)
- [x] Save and verify Recovery Key (user-confirmed)
- [x] Lock and unlock with password (user-confirmed)
- [x] Lock and recover with Recovery Key (user-confirmed)
- [x] Export encrypted backup (user-confirmed)
- [x] Confirm downloaded .fabtex file exists (user-confirmed)
- [ ] Validate/decrypt backup using the new test UI
- [ ] Verify damaged-file and incorrect-credential failure handling
- [ ] Create/read/update encrypted synthetic record
- [ ] Confirm business payload is not readable in IndexedDB
- [ ] Verify browser restart persistence
- [ ] Verify offline app-shell launch after first successful load (user-confirmed; this does not prove offline data writes)
- [ ] Compare Browser Mode and Installed PWA Mode storage behavior
- [ ] Verify storage failure handling
- [ ] Benchmark vault setup/unlock on Xiaomi Pad 6

No real-device test results are claimed beyond the user-confirmed items above. Use synthetic test data only until restore, recovery password reset, security review and target-device tests are complete.
