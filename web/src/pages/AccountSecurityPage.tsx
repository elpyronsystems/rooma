import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Navbar } from "../components/Navbar";
import { PasswordField } from "../components/PasswordField";
import { TwoStepSection } from "../components/TwoStepSection";
import { useAuth } from "../context/AuthContext";
import * as authApi from "../api/auth";
import type { ActiveSession } from "../api/auth";
import { ApiError } from "../api/apiError";
import { passwordProblem, PASSWORD_HINT } from "../utils/passwordRules";
import "./AuthForms.css";
import "./AccountSecurityPage.css";

function describeDevice(userAgent: string | null): string {
  if (!userAgent) return "Unknown device";
  const browser =
    /Edg\//.test(userAgent) ? "Edge" :
    /OPR\//.test(userAgent) ? "Opera" :
    /Chrome\//.test(userAgent) ? "Chrome" :
    /Firefox\//.test(userAgent) ? "Firefox" :
    /Safari\//.test(userAgent) ? "Safari" :
    /Dart|okhttp/i.test(userAgent) ? "Rooma app" : "Browser";
  const os =
    /Android/.test(userAgent) ? "Android" :
    /iPhone|iPad/.test(userAgent) ? "iOS" :
    /Windows/.test(userAgent) ? "Windows" :
    /Mac OS X/.test(userAgent) ? "macOS" :
    /Linux/.test(userAgent) ? "Linux" : "";
  return os ? `${browser} on ${os}` : browser;
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function AccountSecurityPage() {
  const { user, logoutEverywhere } = useAuth();
  const navigate = useNavigate();

  const [hasPassword, setHasPassword] = useState(true);
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [sessionsError, setSessionsError] = useState<string | null>(null);

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwMessage, setPwMessage] = useState<string | null>(null);
  const [pwLoading, setPwLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadSessions = useCallback(async () => {
    try {
      setSessions(await authApi.listSessions());
      setSessionsError(null);
    } catch {
      setSessionsError("Couldn't load your signed-in devices.");
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    authApi.getMe().then((me) => setHasPassword(me.hasPassword)).catch(() => undefined);
    loadSessions();
  }, [user, loadSessions]);

  async function handleChangePassword(event: FormEvent) {
    event.preventDefault();
    setPwError(null);
    setPwMessage(null);
    const problem = passwordProblem(next);
    if (problem) return setPwError(problem);
    if (next !== confirm) return setPwError("The two new passwords don't match.");

    setPwLoading(true);
    try {
      setPwMessage(await authApi.changePassword(current, next));
      setCurrent("");
      setNext("");
      setConfirm("");
      loadSessions();
    } catch (err) {
      setPwError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setPwLoading(false);
    }
  }

  async function handleRevoke(id: string) {
    setBusy(true);
    try {
      await authApi.revokeSession(id);
      await loadSessions();
    } finally {
      setBusy(false);
    }
  }

  async function handleLogoutEverywhere() {
    if (!window.confirm("Sign out on every device, including this one?")) return;
    setBusy(true);
    try {
      await logoutEverywhere();
      navigate("/login", { replace: true });
    } finally {
      setBusy(false);
    }
  }

  if (!user) {
    return (
      <div className="security-page">
        <Navbar />
        <div className="security-page__inner">
          <p>
            <Link to="/login" state={{ redirectTo: "/account/security" }}>
              Log in
            </Link>{" "}
            to manage your account security.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="security-page">
      <Navbar />
      <div className="security-page__inner">
        <h1 className="security-page__title">Account security</h1>

        <section className="security-card">
          <h2>Password</h2>
          {hasPassword ? (
            <>
              <p>Changing your password signs you out on your other devices.</p>
              <form onSubmit={handleChangePassword}>
                <div className="field">
                  <label htmlFor="currentPassword">Current password</label>
                  <PasswordField id="currentPassword" value={current} onChange={setCurrent} required />
                </div>
                <div className="field">
                  <label htmlFor="newPassword">New password</label>
                  <PasswordField id="newPassword" value={next} onChange={setNext} required />
                  <span className="field__hint">{PASSWORD_HINT}</span>
                </div>
                <div className="field">
                  <label htmlFor="confirmNewPassword">Confirm new password</label>
                  <PasswordField id="confirmNewPassword" value={confirm} onChange={setConfirm} required />
                </div>
                {pwError && <div className="form-error">{pwError}</div>}
                {pwMessage && <div className="form-success">{pwMessage}</div>}
                <button className="btn-primary" type="submit" disabled={pwLoading}>
                  {pwLoading ? "Saving…" : "Change password"}
                </button>
              </form>
            </>
          ) : (
            <p>
              You sign in with Google or Microsoft. To add a password, use{" "}
              <Link to="/forgot-password">Forgot password</Link> with your account email.
            </p>
          )}
        </section>

        <TwoStepSection hasPassword={hasPassword} />

        <section className="security-card">
          <h2>Signed-in devices</h2>
          <p>If you see a device you don't recognise, sign it out and change your password.</p>
          {sessionsError && <div className="form-error">{sessionsError}</div>}
          <ul className="security-sessions">
            {sessions.map((s) => (
              <li key={s.id}>
                <div>
                  <div className="security-sessions__device">{describeDevice(s.userAgent)}</div>
                  <div className="security-sessions__meta">
                    Last active {formatWhen(s.lastUsedAt)}
                    {s.ipAddress ? ` · ${s.ipAddress}` : ""} · signed in {formatWhen(s.createdAt)}
                  </div>
                </div>
                {s.current ? (
                  <span className="security-sessions__current">This device</span>
                ) : (
                  <button
                    type="button"
                    className="security-btn-secondary"
                    disabled={busy}
                    onClick={() => handleRevoke(s.id)}
                  >
                    Sign out
                  </button>
                )}
              </li>
            ))}
          </ul>
          <button type="button" className="security-btn-danger" disabled={busy} onClick={handleLogoutEverywhere}>
            Sign out everywhere
          </button>
        </section>
      </div>
    </div>
  );
}
