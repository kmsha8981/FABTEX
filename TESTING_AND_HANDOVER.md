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
- `node --check` on all 23 JavaScript files: passed
- `manifest.webmanifest` JSON parse: passed
- Service Worker precache asset existence: passed (25 assets)
- `npm test`: 5 tests passed, 0 failed
  - Text and numeric validation
  - Record envelope validation
  - AES-GCM JSON encrypt/decrypt
  - 2 MiB+ AES-GCM payload round trip (chunked Base64)

These checks do not simulate a real browser, IndexedDB transaction scheduling, Android PWA installation, or Xiaomi Pad 6 performance.

## Important limitations – not production-ready
1. This is a technical foundation prototype, not a complete ERP.
2. Purchase, Product, Barcode, Stock, Sales, Supplier, Customer, and Reports modules are not included.
3. No Staff account/login or full role/permission UI is included.
4. Backup restore currently validates/decrypts the archive only. It does NOT replace the active database. Safe staging restore and rollback remain to be implemented and tested.
5. Recovery Key unlock works, but the user-facing password-reset/re-wrap workflow after recovery remains incomplete.
6. The PBKDF2 iteration count is a starting value. Benchmark on Xiaomi Pad 6 before production use.
7. IndexedDB data and local encryption cannot protect against a person controlling an already-unlocked device/browser profile.
8. Browser Mode and Installed PWA Mode are both detected. Their storage must be tested on target browsers; do not assume data is shared across app contexts or origins.
9. The PWA must be served from HTTPS or localhost; opening index.html directly with file:// does not provide Service Worker support.
10. No Firebase, Google Drive, GitHub integration, or cloud sync is connected.
11. `allocateDisplayId()` and the IndexedDB repository transaction behavior have static review only; real-browser concurrency testing is still required.

## Local run
Use a static file server, for example:
`python -m http.server 8000`
Then open:
`http://localhost:8000`

For PWA installation and offline testing, serve from a trusted HTTPS origin. Do not deploy to the FABTEX GitHub repository without the separately required approval.

## Xiaomi Pad 6 test checklist
- [ ] First load and IndexedDB initialization
- [ ] Create Owner vault with synthetic test password
- [ ] Save Recovery Key outside the app; verify key
- [ ] Lock and unlock with password
- [ ] Lock and recover with Recovery Key
- [ ] Verify failed-attempt delay
- [ ] Create/read/update encrypted synthetic record
- [ ] Attempt two concurrent updates and verify conflict rejection
- [ ] Confirm business payload is not readable in IndexedDB
- [ ] Write audit event and inspect encrypted details
- [ ] Export encrypted backup
- [ ] Verify backup contains no plaintext business payload
- [ ] Validate/decrypt backup with test credential
- [ ] Verify browser restart persistence
- [ ] Verify offline app-shell launch after first successful load
- [ ] Compare Browser Mode and Installed PWA Mode storage behavior
- [ ] Verify storage failure handling
- [ ] Benchmark vault setup/unlock on Xiaomi Pad 6

No real-device test results are claimed. Use synthetic test data only until restore, recovery password reset, security review and target-device tests are complete.
