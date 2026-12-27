/**
 * Offline support — the "pending changes" queue.
 *
 * Every change you make (add a debt, clear it, record a payment) is first
 * saved on the device as a PendingChange and shown straight away, even with
 * no internet. The DataProvider (lib/data.tsx) then uploads the changes to
 * Supabase in order, as soon as there is a connection.
 *
 * What you see on screen is always:
 *     last copy downloaded from Supabase  +  changes not downloaded yet
 *
 * This file has no React or Supabase code in it, so the logic is easy to
 * test on its own.
 */

import { roundMoney } from "./money";

export type Debt = {
  id: string;
  borrower_name: string;
  /** Positive = money owed to you. Negative = a payment you received. */
  amount: number;
  description: string;
  /** The day the money was lent (or the day a payment was received). */
  due_date: string;
  is_paid: boolean;
  created_at?: string;
  /** Local only: true until this row/change has reached Supabase. */
  pending?: boolean;
};

export type NewDebt = Pick<
  Debt,
  "borrower_name" | "amount" | "description" | "due_date"
>;

type ChangeBase = {
  changeId: string;
  createdAt: string;
  /**
   * True once Supabase has accepted the change. It is still applied on top
   * of the (older) downloaded copy until the next successful download
   * includes it, so nothing flickers on screen.
   */
  sent?: boolean;
};

export type AddChange = ChangeBase & {
  kind: "add";
  /** Temporary id ("local-…") used until Supabase gives the real one. */
  tempId: string;
  /** The real id from Supabase, once uploaded. */
  savedId?: string;
  debt: NewDebt;
};

export type ClearChange = ChangeBase & {
  kind: "clear";
  debtId: string;
};

export type PaymentChange = ChangeBase & {
  kind: "pay";
  debtId: string;
  borrowerName: string;
  payment: number;
  /** What is left on the loan after this payment (0 = fully paid). */
  remaining: number;
  receiptTempId: string;
};

/** One payment spread over several loans (see lib/payments.ts). */
export type LumpPaymentChange = ChangeBase & {
  kind: "pay-many";
  borrowerName: string;
  /** The whole amount received; always the sum of `paid` below. */
  payment: number;
  loans: {
    debtId: string;
    paid: number;
    /** What is left on this loan after the payment (0 = fully paid). */
    remaining: number;
  }[];
  receiptTempId: string;
};

export type PendingChange =
  | AddChange
  | ClearChange
  | PaymentChange
  | LumpPaymentChange;

export const PAYMENT_DESCRIPTION = "Partial Payment";

export function isLocalId(id: string): boolean {
  return id.startsWith("local-");
}

export function makeLocalId(): string {
  return `local-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
}

/** The debts as they should look right now, including unsynced changes. */
export function applyChanges(rows: Debt[], changes: PendingChange[]): Debt[] {
  return changes.reduce(applyChange, rows);
}

function applyChange(rows: Debt[], change: PendingChange): Debt[] {
  const pending = !change.sent;

  switch (change.kind) {
    case "add": {
      const id = change.savedId ?? change.tempId;
      if (rows.some((row) => row.id === id)) return rows;
      const row: Debt = {
        id,
        ...change.debt,
        is_paid: false,
        created_at: change.createdAt,
        pending,
      };
      return [row, ...rows];
    }

    case "clear":
      return rows.map((row) =>
        row.id === change.debtId
          ? { ...row, is_paid: true, pending: pending || row.pending }
          : row
      );

    case "pay": {
      if (!rows.some((row) => row.id === change.debtId)) return rows;
      const updated = rows.map((row) =>
        row.id === change.debtId
          ? {
              ...row,
              amount: change.remaining,
              is_paid: change.remaining <= 0,
              pending: pending || row.pending,
            }
          : row
      );
      const receipt: Debt = {
        id: change.receiptTempId,
        borrower_name: change.borrowerName,
        amount: -change.payment,
        description: PAYMENT_DESCRIPTION,
        due_date: change.createdAt,
        is_paid: true,
        created_at: change.createdAt,
        pending,
      };
      return [receipt, ...updated];
    }

    case "pay-many": {
      const updated = rows.map((row) => {
        const loan = change.loans.find((l) => l.debtId === row.id);
        if (!loan) return row;
        return {
          ...row,
          amount: loan.remaining,
          is_paid: loan.remaining <= 0,
          pending: pending || row.pending,
        };
      });
      const receipt: Debt = {
        id: change.receiptTempId,
        borrower_name: change.borrowerName,
        amount: -change.payment,
        description: PAYMENT_DESCRIPTION,
        due_date: change.createdAt,
        is_paid: true,
        created_at: change.createdAt,
        pending,
      };
      return [receipt, ...updated];
    }
  }
}

/**
 * Marks a change as uploaded. For a new debt, later changes that point at
 * its temporary id (e.g. a payment recorded while still offline) are pointed
 * at the real id from Supabase instead.
 */
export function markSent(
  changes: PendingChange[],
  changeId: string,
  savedId?: string
): PendingChange[] {
  const target = changes.find((c) => c.changeId === changeId);
  const tempId = target?.kind === "add" ? target.tempId : undefined;

  return changes.map((change) => {
    if (change.changeId === changeId) {
      return change.kind === "add"
        ? { ...change, sent: true, savedId }
        : { ...change, sent: true };
    }
    if (!tempId || !savedId) return change;
    if (change.kind === "pay-many") {
      return {
        ...change,
        loans: change.loans.map((loan) =>
          loan.debtId === tempId ? { ...loan, debtId: savedId } : loan
        ),
      };
    }
    if (change.kind !== "add" && change.debtId === tempId) {
      return { ...change, debtId: savedId };
    }
    return change;
  });
}

/**
 * Removes a change Supabase refused. If it was a new debt, changes made to
 * that debt afterwards are removed too, since the debt will never exist. (A
 * payment over several loans only loses the part that went to that debt.)
 */
export function dropChange(
  changes: PendingChange[],
  changeId: string
): PendingChange[] {
  const target = changes.find((c) => c.changeId === changeId);
  const tempId = target?.kind === "add" ? target.tempId : undefined;
  return changes.flatMap((change): PendingChange[] => {
    if (change.changeId === changeId) return [];
    if (!tempId || change.kind === "add") return [change];
    if (change.kind === "pay-many") {
      const loans = change.loans.filter((loan) => loan.debtId !== tempId);
      if (loans.length === change.loans.length) return [change];
      if (loans.length === 0) return [];
      const payment = roundMoney(loans.reduce((sum, loan) => sum + loan.paid, 0));
      return [{ ...change, loans, payment }];
    }
    return change.debtId === tempId ? [] : [change];
  });
}

/** Short human description, used when a change couldn't be saved. */
export function describeChange(change: PendingChange): string {
  switch (change.kind) {
    case "add":
      return `new debt for ${change.debt.borrower_name}`;
    case "clear":
      return "clearing a loan";
    case "pay":
    case "pay-many":
      return `payment from ${change.borrowerName}`;
  }
}
