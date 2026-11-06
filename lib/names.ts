/** "  ahmad   ALI " -> "Ahmad Ali" (Arabic names are left as typed). */
export function toTitleCase(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, " ")
    .replace(
      /\w\S*/g,
      (word) => word.charAt(0).toUpperCase() + word.substring(1).toLowerCase()
    );
}

/**
 * Key used to group debts by person, so "Ahmad", "ahmad " and "AHMAD" all
 * end up in the same group.
 */
export function nameKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}
