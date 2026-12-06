import { FabtexError } from "../core/errors.js";
export function requireText(value, fieldName, maxLength = 200) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength)
    throw new FabtexError("VALIDATION_FAILED", `${fieldName} is required and must be no longer than ${maxLength} characters.`);
  return value.trim();
}
export function requireFiniteNumber(value, fieldName, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max)
    throw new FabtexError("VALIDATION_FAILED", `${fieldName} must be a valid number between ${min} and ${max}.`);
  return value;
}
export function validateRecordEnvelope(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) throw new FabtexError("INVALID_RECORD", "Record must be an object.");
  if (record.id && typeof record.id !== "string") throw new FabtexError("INVALID_ID", "Record ID must be text.");
  return true;
}
