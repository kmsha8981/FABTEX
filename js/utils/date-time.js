export const nowUtc = () => new Date().toISOString();
export const formatIst = value => new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata"
}).format(new Date(value));
