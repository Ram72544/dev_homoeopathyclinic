/**
 * Format a Date as YYYY-MM-DD in the runtime's local timezone
 * (avoids UTC day-shift bugs from `date.toISOString().slice(0, 10)`).
 */
export function getLocalDateISO(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
