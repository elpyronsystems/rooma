import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AuthLayout } from "../components/AuthLayout";
import { PasswordField } from "../components/PasswordField";
import { resetPassword } from "../api/auth";
import { ApiError } from "../api/apiError";
import { passwordProblem, PASSWORD_HINT } from "../utils/passwordRules";
import "./AuthForms.css";

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [token] = useState(() => searchParams.get("token") ?? "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Take the token out of the address bar so it doesn't linger in history
  // or get shared by accident.
  useEffect(() => {
    if (searchParams.has("token")) {
      window.history.replaceState(null, "", "/reset-password");
    }
  }, [searchParams]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const problem = passwordProblem(password);
    if (problem) return setError(problem);
    if (password !== confirm) return setError("The two passwords don't match.");

    setIsLoading(true);
    try {
      setMessage(await resetPassword(token, password));
      setTimeout(() => navigate("/login", { replace: true }), 2500);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  if (!token) {
    return (
      <AuthLayout>
        <div className="auth-form">
          <h2>Reset password</h2>
          <div className="form-error">This reset link is incomplete. Request a new one.</div>
          <p className="auth-form__switch">
            <Link to="/forgot-password">Request a new link</Link>
          </p>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <form className="auth-form" onSubmit={handleSubmit}>
        <h2>Choose a new password</h2>
        <p className="auth-form__intro">This signs you out on every device.</p>

        {message ? (
          <div className="form-success">{message}</div>
        ) : (
          <>
            <div className="auth-form__fields">
              <div className="field">
                <label htmlFor="newPassword">New password</label>
                <PasswordField id="newPassword" value={password} onChange={setPassword} required />
                <span className="field__hint">{PASSWORD_HINT}</span>
              </div>
              <div className="field">
                <label htmlFor="confirmPassword">Confirm new password</label>
                <PasswordField id="confirmPassword" value={confirm} onChange={setConfirm} required />
              </div>
            </div>

            {error && <div className="form-error">{error}</div>}

            <button className="btn-primary" type="submit" disabled={isLoading}>
              {isLoading ? "Saving…" : "Save new password"}
            </button>
          </>
        )}
      </form>
    </AuthLayout>
  );
}
