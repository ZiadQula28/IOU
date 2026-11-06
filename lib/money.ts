/**
 * Money helpers.
 *
 * The Jordanian Dinar has 3 decimal places (1 JOD = 1000 fils), so amounts are
 * rounded to 3 decimals. This also stops floating point drift such as
 * 50 - 33.33 = 16.670000000000002 from ending up in the database.
 */

const FORMATTER = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 3,
});

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

/** 50 -> "JOD 50.00", 12.5 -> "JOD 12.50", 0.125 -> "JOD 0.125" */
export function formatJOD(value: number): string {
  return `JOD ${FORMATTER.format(roundMoney(value))}`;
}

/**
 * Turns what the user typed into an amount, or null if it isn't a valid
 * positive number.
 *
 * Accepts Arabic-Indic digits (٠١٢…) and Persian digits (۰۱۲…) from Arabic
 * keyboards, and "," or "٫" as the decimal separator, because some phone
 * keyboards show those instead of ".".
 */
export function parseAmount(input: string): number | null {
  const normalized = input
    .trim()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٫,]/g, ".");

  // Digits with at most one decimal point, e.g. "50", "12.5", ".5", "7."
  if (!/^(\d+\.?\d*|\.\d+)$/.test(normalized)) return null;

  const value = roundMoney(Number(normalized));
  if (!Number.isFinite(value) || value <= 0) return null;
  return value;
}
