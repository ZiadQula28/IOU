import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppState, Platform } from "react-native";
import { roundMoney } from "./money";
import type { PaymentSplit } from "./payments";
import {
  PAYMENT_DESCRIPTION,
  applyChanges,
  describeChange,
  dropChange,
  makeLocalId,
  markSent,
  type Debt,
  type NewDebt,
  type PendingChange,
} from "./pending-changes";
import { supabase } from "./supabase";

/**
 * All of the app's data lives here, so every screen shows the same thing and
 * works offline.
 *
 *  - On start, the last saved copy is loaded from the device (instant, works
 *    offline).
 *  - Changes are queued (see lib/pending-changes.ts) and shown immediately.
 *  - Whenever there's a connection, queued changes are uploaded in order and
 *    a fresh copy is downloaded from Supabase.
 */

export type Profile = {
  full_name: string | null;
  avatar_url: string | null;
  email: string | null;
};

type SavedData = {
  rows: Debt[];
  profile: Profile | null;
  changes: PendingChange[];
  lastSyncedAt: string | null;
};

type DataContextValue = {
  /** Debts with any unsynced changes already applied. */
  debts: Debt[];
  profile: Profile | null;
  /** True only on the very first load, before there's anything to show. */
  initialLoading: boolean;
  /** False when the last attempt to reach Supabase failed. */
  reachable: boolean;
  syncing: boolean;
  pendingCount: number;
  lastSyncedAt: string | null;
  /** A change Supabase refused to save, explained for the user. */
  syncProblem: string | null;
  dismissSyncProblem: () => void;
  /** Sync now. Without `force`, skipped if we synced in the last few seconds. */
  refresh: (options?: { force?: boolean }) => Promise<void>;
  addDebt: (debt: NewDebt) => void;
  clearDebt: (debtId: string) => void;
  recordPayment: (debtId: string, payment: number) => void;
  /** One payment spread over several of a person's loans. */
  recordLumpPayment: (splits: PaymentSplit[]) => void;
  updateProfileLocally: (changes: Partial<Profile>) => void;
};

const EMPTY: SavedData = { rows: [], profile: null, changes: [], lastSyncedAt: null };
const REFRESH_THROTTLE_MS = 10_000;
const RETRY_INTERVAL_MS = 30_000;
const PAGE_SIZE = 1000;

const storageKey = (userId: string) => `iou:data:${userId}`;

/** Deletes the copy saved on this device (used when logging out). */
export async function clearSavedData(userId: string) {
  await AsyncStorage.removeItem(storageKey(userId)).catch(() => {});
}

function parseSavedData(raw: string | null): SavedData {
  if (!raw) return EMPTY;
  try {
    const parsed = JSON.parse(raw);
    return {
      rows: Array.isArray(parsed.rows) ? parsed.rows : [],
      profile: parsed.profile ?? null,
      changes: Array.isArray(parsed.changes) ? parsed.changes : [],
      lastSyncedAt: parsed.lastSyncedAt ?? null,
    };
  } catch {
    return EMPTY;
  }
}

async function loadSavedData(userId: string): Promise<SavedData> {
  try {
    return parseSavedData(await AsyncStorage.getItem(storageKey(userId)));
  } catch {
    return EMPTY;
  }
}

/**
 * Web only: if the app is open in several browser tabs, only one of them
 * syncs at a time (otherwise two tabs could upload the same change twice).
 */
async function withSyncLock(userId: string, task: () => Promise<void>): Promise<void> {
  if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.locks) {
    await navigator.locks.request(`iou-sync:${userId}`, task);
    return;
  }
  await task();
}

// ---------------------------------------------------------------------------
// Talking to Supabase
// ---------------------------------------------------------------------------

type UploadResult =
  | { outcome: "saved"; savedId?: string }
  /** Network problem / server busy — try again later. */
  | { outcome: "retry" }
  /** Supabase refused the change; retrying won't help. */
  | { outcome: "rejected"; message: string };

function classify(error: { message: string }, status: number): UploadResult {
  // status 0 = no response (offline / timeout), 401 = login token expired.
  if (status === 0 || status === 401 || status === 408 || status === 429 || status >= 500) {
    return { outcome: "retry" };
  }
  return { outcome: "rejected", message: error.message };
}

async function uploadChange(change: PendingChange, userId: string): Promise<UploadResult> {
  try {
    switch (change.kind) {
      case "add": {
        const { data, error, status } = await supabase
          .from("debts")
          .insert({ user_id: userId, ...change.debt, is_paid: false })
          .select("id")
          .single();
        if (error) return classify(error, status);
        return { outcome: "saved", savedId: String(data.id) };
      }

      case "clear": {
        const { error, status } = await supabase
          .from("debts")
          .update({ is_paid: true })
          .eq("id", change.debtId)
          .eq("user_id", userId);
        if (error) return classify(error, status);
        return { outcome: "saved" };
      }

      case "pay": {
        // Setting the remaining amount (rather than subtracting) means it's
        // safe to retry this step if the receipt below fails to upload.
        const update = await supabase
          .from("debts")
          .update({ amount: change.remaining, is_paid: change.remaining <= 0 })
          .eq("id", change.debtId)
          .eq("user_id", userId);
        if (update.error) return classify(update.error, update.status);

        // A negative "receipt" row so the payment shows up in History.
        const receipt = await supabase.from("debts").insert({
          user_id: userId,
          borrower_name: change.borrowerName,
          amount: -change.payment,
          description: PAYMENT_DESCRIPTION,
          is_paid: true,
          due_date: change.createdAt,
        });
        if (receipt.error) return classify(receipt.error, receipt.status);
        return { outcome: "saved" };
      }

      case "pay-many": {
        // Same idea as "pay": every step sets a final value, so if the
        // connection drops halfway the whole thing can safely run again.
        for (const loan of change.loans) {
          const update = await supabase
            .from("debts")
            .update({ amount: loan.remaining, is_paid: loan.remaining <= 0 })
            .eq("id", loan.debtId)
            .eq("user_id", userId);
          if (update.error) return classify(update.error, update.status);
        }

        // One receipt for the whole amount, so History shows what you were
        // actually handed instead of many small pieces.
        const receipt = await supabase.from("debts").insert({
          user_id: userId,
          borrower_name: change.borrowerName,
          amount: -change.payment,
          description: PAYMENT_DESCRIPTION,
          is_paid: true,
          due_date: change.createdAt,
        });
        if (receipt.error) return classify(receipt.error, receipt.status);
        return { outcome: "saved" };
      }
    }
  } catch {
    return { outcome: "retry" };
  }
}

/** `profile` is undefined if it couldn't be read (the debts still count). */
async function downloadAll(
  userId: string
): Promise<{ rows: Debt[]; profile: Profile | null | undefined } | null> {
  try {
    const rows: Debt[] = [];
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await supabase
        .from("debts")
        .select("id, borrower_name, amount, description, due_date, is_paid, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .order("id", { ascending: true })
        .range(from, from + PAGE_SIZE - 1);
      if (error) return null;
      for (const row of data) {
        rows.push({
          id: String(row.id),
          borrower_name: row.borrower_name ?? "",
          amount: Number(row.amount) || 0,
          description: row.description ?? "",
          due_date: row.due_date ?? row.created_at ?? "",
          is_paid: Boolean(row.is_paid),
          created_at: row.created_at ?? undefined,
        });
      }
      if (data.length < PAGE_SIZE) break;
    }

    const { data: profile, error } = await supabase
      .from("profiles")
      .select("full_name, avatar_url, email")
      .eq("id", userId)
      .maybeSingle();

    return { rows, profile: error ? undefined : (profile ?? null) };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({
  userId,
  children,
}: {
  userId: string | null;
  children: ReactNode;
}) {
  const [data, setData] = useState<SavedData>(EMPTY);
  const [loadedFromDevice, setLoadedFromDevice] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [reachable, setReachable] = useState(true);
  const [syncProblem, setSyncProblem] = useState<string | null>(null);

  // Refs hold the latest values for the async sync loop.
  const dataRef = useRef<SavedData>(EMPTY);
  const userRef = useRef<string | null>(null);
  const syncRunning = useRef(false);
  const syncQueued = useRef(false);
  const lastSyncFinished = useRef(0);

  /** Update the data, re-render, and save it on the device. */
  const commit = useCallback((update: (prev: SavedData) => SavedData) => {
    const next = update(dataRef.current);
    dataRef.current = next;
    setData(next);
    const uid = userRef.current;
    if (uid) {
      AsyncStorage.setItem(storageKey(uid), JSON.stringify(next)).catch(() => {});
    }
  }, []);

  const syncOnce = useCallback(
    async (uid: string) => {
      const stillCurrent = () => userRef.current === uid;

      if (Platform.OS === "web" && !navigator.onLine) {
        setReachable(false);
        return;
      }

      // Make sure we're talking to Supabase as this user. Without a valid
      // session, queries would run anonymously and come back empty.
      const { data: auth } = await supabase.auth.getSession();
      if (!stillCurrent()) return;
      if (!auth.session || auth.session.user.id !== uid) {
        setReachable(false);
        return;
      }

      // 1. Upload queued changes, oldest first.
      for (;;) {
        const change = dataRef.current.changes.find((c) => !c.sent);
        if (!change) break;

        const result = await uploadChange(change, uid);
        if (!stillCurrent()) return;

        if (result.outcome === "retry") {
          setReachable(false);
          return;
        }
        if (result.outcome === "rejected") {
          commit((prev) => ({ ...prev, changes: dropChange(prev.changes, change.changeId) }));
          setSyncProblem(
            `Couldn't save the ${describeChange(change)}: ${result.message}`
          );
          continue;
        }
        commit((prev) => ({
          ...prev,
          changes: markSent(prev.changes, change.changeId, result.savedId),
        }));
      }

      // 2. Download a fresh copy.
      const fresh = await downloadAll(uid);
      if (!stillCurrent()) return;
      if (!fresh) {
        setReachable(false);
        return;
      }
      commit((prev) => ({
        rows: fresh.rows,
        profile: fresh.profile === undefined ? prev.profile : fresh.profile,
        // Uploaded changes are now part of the download.
        changes: prev.changes.filter((c) => !c.sent),
        lastSyncedAt: new Date().toISOString(),
      }));
      setReachable(true);
    },
    [commit]
  );

  const sync = useCallback(async () => {
    const uid = userRef.current;
    if (!uid) return;
    if (syncRunning.current) {
      syncQueued.current = true; // run again when the current sync ends
      return;
    }
    syncRunning.current = true;
    setSyncing(true);
    try {
      do {
        syncQueued.current = false;
        await withSyncLock(uid, async () => {
          if (Platform.OS === "web") {
            // Another tab may have synced while we waited for the lock.
            const latest = await loadSavedData(uid);
            if (userRef.current !== uid) return;
            dataRef.current = latest;
            setData(latest);
          }
          await syncOnce(uid);
        });
      } while (syncQueued.current && userRef.current === uid);
    } finally {
      syncRunning.current = false;
      lastSyncFinished.current = Date.now();
      setSyncing(false);
    }
  }, [syncOnce]);

  // Load the saved copy whenever the logged-in user changes.
  useEffect(() => {
    userRef.current = userId;
    dataRef.current = EMPTY;
    setData(EMPTY);
    setLoadedFromDevice(false);
    setSyncProblem(null);
    setReachable(true);
    if (!userId) return;

    let cancelled = false;
    loadSavedData(userId).then((saved) => {
      if (cancelled) return;
      dataRef.current = saved;
      setData(saved);
      setLoadedFromDevice(true);
      void sync();
    });
    return () => {
      cancelled = true;
    };
  }, [userId, sync]);

  // Sync when the connection comes back / the app returns to the foreground,
  // and keep retrying while there are changes waiting to upload.
  useEffect(() => {
    if (!userId) return;
    const cleanups: (() => void)[] = [];

    if (Platform.OS === "web") {
      const onOnline = () => void sync();
      const onOffline = () => setReachable(false);
      const onVisible = () => {
        if (document.visibilityState === "visible") void sync();
      };
      // Another tab changed the saved data — show the same thing here.
      const onStorage = (event: StorageEvent) => {
        if (event.key !== storageKey(userId) || event.newValue === null) return;
        const latest = parseSavedData(event.newValue);
        dataRef.current = latest;
        setData(latest);
      };
      window.addEventListener("online", onOnline);
      window.addEventListener("offline", onOffline);
      window.addEventListener("storage", onStorage);
      document.addEventListener("visibilitychange", onVisible);
      cleanups.push(() => {
        window.removeEventListener("online", onOnline);
        window.removeEventListener("offline", onOffline);
        window.removeEventListener("storage", onStorage);
        document.removeEventListener("visibilitychange", onVisible);
      });
    } else {
      const subscription = AppState.addEventListener("change", (state) => {
        if (state === "active") void sync();
      });
      cleanups.push(() => subscription.remove());
    }

    const timer = setInterval(() => {
      if (dataRef.current.changes.some((c) => !c.sent)) void sync();
    }, RETRY_INTERVAL_MS);
    cleanups.push(() => clearInterval(timer));

    return () => cleanups.forEach((cleanup) => cleanup());
  }, [userId, sync]);

  const refresh = useCallback(
    async (options?: { force?: boolean }) => {
      const recentlySynced = Date.now() - lastSyncFinished.current < REFRESH_THROTTLE_MS;
      if (!options?.force && (recentlySynced || syncRunning.current)) return;
      await sync();
    },
    [sync]
  );

  const queueChange = useCallback(
    (change: PendingChange) => {
      commit((prev) => ({ ...prev, changes: [...prev.changes, change] }));
      void sync();
    },
    [commit, sync]
  );

  const addDebt = useCallback(
    (debt: NewDebt) => {
      queueChange({
        kind: "add",
        changeId: makeLocalId(),
        createdAt: new Date().toISOString(),
        tempId: makeLocalId(),
        debt: { ...debt, amount: roundMoney(debt.amount) },
      });
    },
    [queueChange]
  );

  const clearDebt = useCallback(
    (debtId: string) => {
      queueChange({
        kind: "clear",
        changeId: makeLocalId(),
        createdAt: new Date().toISOString(),
        debtId,
      });
    },
    [queueChange]
  );

  const recordPayment = useCallback(
    (debtId: string, payment: number) => {
      const current = applyChanges(dataRef.current.rows, dataRef.current.changes);
      const debt = current.find((d) => d.id === debtId);
      if (!debt) throw new Error("This loan no longer exists.");

      const remaining = roundMoney(debt.amount - payment);
      queueChange({
        kind: "pay",
        changeId: makeLocalId(),
        createdAt: new Date().toISOString(),
        debtId,
        borrowerName: debt.borrower_name,
        payment: roundMoney(payment),
        remaining: remaining < 0.001 ? 0 : remaining,
        receiptTempId: makeLocalId(),
      });
    },
    [queueChange]
  );

  const recordLumpPayment = useCallback(
    (splits: PaymentSplit[]) => {
      const current = applyChanges(dataRef.current.rows, dataRef.current.changes);
      let borrowerName = "";
      const loans = splits.map(({ debtId, paid }) => {
        const debt = current.find((d) => d.id === debtId);
        if (!debt || debt.is_paid || paid > debt.amount) {
          throw new Error("These loans just changed. Check the amounts and try again.");
        }
        borrowerName = debt.borrower_name;
        return { debtId, paid, remaining: roundMoney(debt.amount - paid) };
      });

      queueChange({
        kind: "pay-many",
        changeId: makeLocalId(),
        createdAt: new Date().toISOString(),
        borrowerName,
        payment: roundMoney(loans.reduce((sum, loan) => sum + loan.paid, 0)),
        loans,
        receiptTempId: makeLocalId(),
      });
    },
    [queueChange]
  );

  const updateProfileLocally = useCallback(
    (changes: Partial<Profile>) => {
      commit((prev) => ({
        ...prev,
        profile: {
          full_name: null,
          avatar_url: null,
          email: null,
          ...prev.profile,
          ...changes,
        },
      }));
    },
    [commit]
  );

  const dismissSyncProblem = useCallback(() => setSyncProblem(null), []);

  const value = useMemo<DataContextValue>(() => {
    const hasData = data.lastSyncedAt !== null || data.changes.length > 0;
    return {
      debts: applyChanges(data.rows, data.changes),
      profile: data.profile,
      initialLoading: !hasData && (!loadedFromDevice || syncing),
      reachable,
      syncing,
      pendingCount: data.changes.filter((c) => !c.sent).length,
      lastSyncedAt: data.lastSyncedAt,
      syncProblem,
      dismissSyncProblem,
      refresh,
      addDebt,
      clearDebt,
      recordPayment,
      recordLumpPayment,
      updateProfileLocally,
    };
  }, [
    data,
    loadedFromDevice,
    syncing,
    reachable,
    syncProblem,
    dismissSyncProblem,
    refresh,
    addDebt,
    clearDebt,
    recordPayment,
    recordLumpPayment,
    updateProfileLocally,
  ]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataContextValue {
  const value = useContext(DataContext);
  if (!value) throw new Error("useData must be used inside <DataProvider>");
  return value;
}
