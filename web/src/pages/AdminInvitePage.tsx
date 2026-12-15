import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AuthLayout } from "../components/AuthLayout";
import { PasswordField } from "../components/PasswordField";
import { acceptAdminInvite, checkAdminInvite } from "../api/auth";
import { ApiError } from "../api/apiError";
import { passwordProblem, PASSWORD_HINT } from "../utils/passwordRules";
import "./AuthForms.css";

// The invite token travels after the # in the link, so it is never sent to a
// web server. It is read once, then removed from the address bar.
function readToken(): string {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  return params.get("token") ?? "";
}

export function AdminInvitePage() {
  const navigate = useNavigate();
  const [token] = useState(readToken);
  const [invitee, setInvitee] = useState<{ fullName: string; email: string } | null>(null);
  const [checking, setChecking] = useState(Boolean(token));
  const [linkError, setLinkError] = useState<string | null>(null);

  const [accessCode, setAccessCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null, "", "/admin-invite");
  }, []);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    checkAdminInvite(token)
      .then((info) => {
        if (!cancelled) setInvitee(info);
      })
      .catch((err) => {
        if (!cancelled) setLinkError(err instanceof ApiError ? err.message : "Couldn't check this invite. Please try again.");
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const problem = passwordProblem(password);
    if (problem) return setError(problem);
    if (password !== confirm) return setError("The two passwords don't match.");

    setIsLoading(true);
    try {
      setDone(await acceptAdminInvite({ token, accessCode: accessCode.trim(), password }));
      setTimeout(() => navigate("/admin-access", { replace: true }), 3000);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  if (!token || linkError) {
    return (
      <AuthLayout variant="admin">
        <div className="auth-form">
          <h2>Invitation</h2>
          <div className="form-error">
            {linkError ?? "This invite link is incomplete. Open the full link from your invitation email."}
          </div>
          <p className="auth-form__switch">
            <Link to="/admin-access">Already have an admin account? Log in</Link>
          </p>
        </div>
      </AuthLayout>
    );
  }

  if (checking) {
    return (
      <AuthLayout variant="admin">
        <div className="auth-form">
          <h2>Invitation</h2>
          <p className="auth-form__intro">Checking your invitation…</p>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout variant="admin">
      <form className="auth-form" onSubmit={handleSubmit}>
        <h2>Welcome to the Rooma team</h2>
        <p className="auth-form__intro">
          {invitee ? `${invitee.fullName}, you're invited as an admin (${invitee.email}). ` : ""}
          Enter the admin access code you were given, then choose your own password.
        </p>

        {done ? (
          <div className="form-success">
            {done} Taking you to the admin login. After you log in, open Account Security to add Face ID or fingerprint.
          </div>
        ) : (
          <>
            <div className="auth-form__fields">
              <div className="field">
                <label htmlFor="inviteAccessCode">Admin access code</label>
                <input
                  id="inviteAccessCode"
                  type="password"
                  autoComplete="off"
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="invitePassword">Choose a password</label>
                <PasswordField id="invitePassword" value={password} onChange={setPassword} required />
                <span className="field__hint">{PASSWORD_HINT}</span>
              </div>
              <div className="field">
                <label htmlFor="inviteConfirm">Confirm password</label>
                <PasswordField id="inviteConfirm" value={confirm} onChange={setConfirm} required />
              </div>
            </div>
            {error && <div className="form-error">{error}</div>}
            <button className="btn-primary" type="submit" disabled={isLoading}>
              {isLoading ? "Please wait…" : "Create my admin account"}
            </button>
          </>
        )}
      </form>
    </AuthLayout>
  );
}
