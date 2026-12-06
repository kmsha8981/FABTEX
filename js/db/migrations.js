import { createSchema } from "./schema.js";
export const CURRENT_SCHEMA_VERSION = 1;
export function runUpgrade(db, oldVersion, newVersion, transaction) {
  // Version 1 is the initial foundation. Future upgrades must be additive and tested on a copy.
  if (oldVersion < 1 && newVersion >= 1) createSchema(db);
  // Keep the transaction parameter available for future explicit data migrations.
  void transaction;
}
