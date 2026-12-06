export const CONFIG = Object.freeze({
  appName: "FABTEX",
  databaseName: "fabtex_local",
  schemaVersion: 1,
  appVersion: "0.2.0",
  // PBKDF2 iteration count is a starting value. Benchmark on Xiaomi Pad 6 before production use.
  pbkdf2Iterations: 310000,
  pbkdf2Hash: "SHA-256",
  encryption: "AES-GCM",
  encryptionKeyLength: 256,
  ivLengthBytes: 12,
  saltLengthBytes: 16,
  recoveryKeyLengthBytes: 32,
  maxUnlockFailuresBeforeDelay: 5
});
