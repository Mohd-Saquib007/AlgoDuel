// Converts an ISO date string to the "YYYY-MM-DDTHH:mm" shape
// <input type="datetime-local"> expects (local time, no seconds/timezone),
// and back again to a real Date for submission.
export function toDatetimeLocal(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromDatetimeLocal(localString) {
  if (!localString) return null;
  return new Date(localString).toISOString();
}
