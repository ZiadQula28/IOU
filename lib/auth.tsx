import AsyncStorage from "@react-native-async-storage/async-storage";
import { isAuthRetryableFetchError, type User } from "@supabase/supabase-js";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Platform } from "react-native";
import { clearSavedData } from "./data";
import { supabase } from "./supabase";

/**
 * Keeps track of who is logged in.
 *
 * Why not just ask Supabase? When the phone is offline and the login token
 * has expired (after ~1 hour), Supabase keeps retrying the token refresh for
 * ~25 seconds and then reports "no session" — which would kick you to the
 * login screen every time you open the app without internet. Instead, we
 * remember the last logged-in user on the device and open the app for them
 * immediately; Supabase catches up in the background once it's back online.
 * You're only logged out if Supabase says the session is really gone.
 */

export type AuthUser = { id: string; email: string | null };

type AuthStatus = "loading" | "signedIn" | "signedOut";

type AuthContextValue = {
  status: AuthStatus;
  user: AuthUser | null;
  /** Resolves with an error message if logging out failed (e.g. offline). */
  signOut: () => Promise<string | null>;
};

const LAST_USER_KEY = "iou:last-user";

const AuthContext = createContext<AuthContextValue | null>(null);

function toAuthUser(user: User): AuthUser {
  return { id: user.id, email: user.email ?? null };
}

async function readLastUser(): Promise<AuthUser | null> {
  try {
    const raw = await AsyncStorage.getItem(LAST_USER_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed.id === "string" ? parsed : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ status: AuthStatus; user: AuthUser | null }>(
    { status: "loading", user: null }
  );

  const setSignedIn = useCallback((user: AuthUser) => {
    setState((prev) =>
      prev.status === "signedIn" &&
      prev.user?.id === user.id &&
      prev.user.email === user.email
        ? prev
        : { status: "signedIn", user }
    );
    AsyncStorage.setItem(LAST_USER_KEY, JSON.stringify(user)).catch(() => {});
  }, []);

  const setSignedOut = useCallback(() => {
    setState({ status: "signedOut", user: null });
    AsyncStorage.removeItem(LAST_USER_KEY).catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;

    (async () => {
      // 1. Open instantly for the last user (works offline).
      const lastUser = await readLastUser();
      if (!active) return;
      if (lastUser) setState({ status: "signedIn", user: lastUser });

      // 2. Then check with Supabase.
      const { data, error } = await supabase.auth.getSession();
      if (!active) return;
      if (data.session) {
        setSignedIn(toAuthUser(data.session.user));
      } else if (error && isAuthRetryableFetchError(error) && lastUser) {
        // Offline — keep the app open with the saved data.
      } else {
        setSignedOut();
      }
    })();

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "SIGNED_OUT") {
        setSignedOut();
      } else if (session) {
        setSignedIn(toAuthUser(session.user));
      }
      // INITIAL_SESSION without a session is handled by step 2 above.
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [setSignedIn, setSignedOut]);

  const signOut = useCallback(async (): Promise<string | null> => {
    const offlineMessage =
      "You're offline. Connect to the internet to log out.";
    if (Platform.OS === "web" && !navigator.onLine) return offlineMessage;

    const userId = state.user?.id;
    const { error } = await supabase.auth.signOut();
    if (error) {
      return isAuthRetryableFetchError(error) ? offlineMessage : error.message;
    }
    if (userId) await clearSavedData(userId);
    setSignedOut();
    return null;
  }, [state.user?.id, setSignedOut]);

  const value = useMemo(
    () => ({ status: state.status, user: state.user, signOut }),
    [state, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}
