export class FabtexError extends Error {
  constructor(code, message, cause) {
    super(message, cause ? { cause } : undefined);
    this.name = "FabtexError";
    this.code = code;
  }
}
export function normalizeError(error) {
  if (error instanceof FabtexError) return { code: error.code, message: error.message };
  return { code: "UNEXPECTED_ERROR", message: error?.message || "An unexpected error occurred." };
}
