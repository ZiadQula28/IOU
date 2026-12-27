import { parseStoredDate } from "./dates";
import { roundMoney } from "./money";
import type { Debt } from "./pending-changes";

/**
 * Splitting one payment over several loans.
 *
 * When someone who owes you many small loans hands you one amount, we decide
 * which loans it pays in this order (accounting apps do the same):
 *  1. Loans you picked yourself.
 *  2. If you picked none: a loan of exactly that amount, if there is one.
 *  3. Everything else, oldest loan first.
 * The last loan reached may be only partly paid; it stays open with the rest.
 */

/** How much of the payment goes to one loan. */
export type PaymentSplit = { debtId: string; paid: number };

const time = (value: string | undefined) =>
  value ? parseStoredDate(value).getTime() || 0 : 0;

export function oldestFirst(debts: Debt[]): Debt[] {
  return [...debts].sort(
    (a, b) =>
      time(a.due_date) - time(b.due_date) || time(a.created_at) - time(b.created_at)
  );
}

/** `debts` are one person's open loans; `payment` is at most their total. */
export function splitPayment(
  debts: Debt[],
  payment: number,
  pickedIds: string[] = []
): PaymentSplit[] {
  const sorted = oldestFirst(debts);
  const picked = sorted.filter((debt) => pickedIds.includes(debt.id));

  if (picked.length === 0) {
    const exact = sorted.find((debt) => roundMoney(debt.amount) === payment);
    if (exact) return [{ debtId: exact.id, paid: payment }];
  }

  const splits: PaymentSplit[] = [];
  let left = payment;
  for (const debt of [...picked, ...sorted.filter((d) => !picked.includes(d))]) {
    if (left <= 0) break;
    const paid = roundMoney(Math.min(left, debt.amount));
    splits.push({ debtId: debt.id, paid });
    left = roundMoney(left - paid);
  }
  return splits;
}
