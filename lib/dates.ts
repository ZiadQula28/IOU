/**
 * Date helpers for the "date lent" (stored in the `due_date` column).
 *
 * We save the chosen day at 12:00 local time. Saving midnight (what
 * `new Date().toISOString()` gives after picking a day) can shift the date by
 * one day once it is converted to UTC — e.g. a loan made at 1am in Amman
 * would show up as the previous day.
 */

const DISPLAY_FORMAT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function toStoredDate(day: Date): string {
  const noon = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 12);
  return noon.toISOString();
}

/** Reads both "2026-11-06" (date column) and full ISO timestamps. */
export function parseStoredDate(value: string): Date {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (dateOnly) {
    return new Date(+dateOnly[1], +dateOnly[2] - 1, +dateOnly[3]);
  }
  return new Date(value);
}

/** "6 Nov 2026" */
export function formatDate(value: string | Date): string {
  const date = typeof value === "string" ? parseStoredDate(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  return DISPLAY_FORMAT.format(date);
}

/** "YYYY-MM-DD" in local time, used by the web date input. */
export function toInputDate(day: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}
