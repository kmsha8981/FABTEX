export const ok = (data = null) => ({ ok: true, data, error: null });
export const fail = (code, message, cause = null) => ({
  ok: false, data: null, error: { code, message, cause: cause ? String(cause.message || cause) : null }
});
