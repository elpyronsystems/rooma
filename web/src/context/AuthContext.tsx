import { createContext, useContext, useState, useCallback, useEffect, useRef, type ReactNode } from "react";
import type { User } from "../api/types";
import * as authApi from "../api/auth";
import * as mfaApi from "../api/mfa";
import { isMfaChallenge, type MfaChallenge } from "../api/mfa";

interface AuthContextValue {
  user: User | null;
  /** Returns the user, or an MfaChallenge when a second step is still needed. */
  login: (identifier: string, password: string, gateToken?: string) => Promise<User | MfaChallenge>;
  finishMfaWithCode: (mfaToken: string, code: string) => Promise<User>;
  finishMfaWithPasskey: (mfaToken: string, challengeToken: string, response: unknown) => Promise<User>;
  loginWithOAuth: (provider: "google" | "microsoft", idToken: string) => Promise<User>;
  logout: () => Promise<void>;
  logoutEverywhere: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

// Admin accounts are signed out after this long without any activity on
// the page (the server also ends idle admin sessions after 30 minutes).
const ADMIN_IDLE_LIMIT_MS = 15 * 60 * 1000;
const ACTIVITY_EVENTS = ["mousemove", "mousedown", "keydown", "touchstart", "scroll"] as const;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isRestoring, setIsRestoring] = useState(true);
  const lastActivity = useRef(Date.now());

  // After a reload the access token (kept only in memory) is gone; the
  // httpOnly refresh cookie gets a new one if the session is still alive.
  useEffect(() => {
    let cancelled = false;
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000));
    Promise.race([authApi.restoreSession(), timeout])
      .then((restored) => {
        if (!cancelled && restored) setUser(restored);
      })
      .finally(() => {
        if (!cancelled) setIsRestoring(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (identifier: string, password: string, gateToken?: string) => {
    const result = await authApi.login(identifier, password, gateToken);
    if (isMfaChallenge(result)) return result;
    setUser(result);
    return result;
  }, []);

  const finishMfaWithCode = useCallback(async (mfaToken: string, code: string) => {
    const u = await mfaApi.loginWithCode(mfaToken, code);
    setUser(u);
    return u;
  }, []);

  const finishMfaWithPasskey = useCallback(async (mfaToken: string, challengeToken: string, response: unknown) => {
    const u = await mfaApi.loginWithPasskey(mfaToken, challengeToken, response);
    setUser(u);
    return u;
  }, []);

  const loginWithOAuth = useCallback(async (provider: "google" | "microsoft", idToken: string) => {
    const loggedInUser = await authApi.oauthLogin(provider, idToken);
    setUser(loggedInUser);
    return loggedInUser;
  }, []);

  const logout = useCallback(async () => {
    setUser(null);
    await authApi.logout();
  }, []);

  const logoutEverywhere = useCallback(async () => {
    await authApi.logoutEverywhere();
    setUser(null);
  }, []);

  // Fired by the API client when the session can't be refreshed any more.
  useEffect(() => {
    function handleAuthExpired() {
      setUser(null);
    }
    window.addEventListener("rooma:auth-expired", handleAuthExpired);
    return () => window.removeEventListener("rooma:auth-expired", handleAuthExpired);
  }, []);

  // Inactivity sign-out for admins.
  useEffect(() => {
    if (user?.role !== "admin") return;
    lastActivity.current = Date.now();
    const markActive = () => {
      lastActivity.current = Date.now();
    };
    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, markActive, { passive: true }));
    const timer = window.setInterval(() => {
      if (Date.now() - lastActivity.current > ADMIN_IDLE_LIMIT_MS) {
        logout().then(() => window.location.assign("/admin-access"));
      }
    }, 15 * 1000);
    return () => {
      ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, markActive));
      window.clearInterval(timer);
    };
  }, [user?.role, logout]);

  if (isRestoring) {
    return null;
  }

  return (
    <AuthContext.Provider value={{ user, login, finishMfaWithCode, finishMfaWithPasskey, loginWithOAuth, logout, logoutEverywhere }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
