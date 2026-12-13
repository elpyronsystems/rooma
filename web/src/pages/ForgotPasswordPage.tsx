import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AuthLayout } from "../components/AuthLayout";
import { forgotPassword } from "../api/auth";
import { ApiError } from "../api/apiError";
import "./AuthForms.css";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      setMessage(await forgotPassword(email.trim()));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <AuthLayout>
      <form className="auth-form" onSubmit={handleSubmit}>
        <h2>Forgot password</h2>
        <p className="auth-form__intro">
          Enter the email on your Rooma account and we'll send you a link to choose a new password.
        </p>

        {message ? (
          <div className="form-success">{message}</div>
        ) : (
          <>
            <div className="auth-form__fields">
              <div className="field">
                <label htmlFor="email">Email</label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoFocus
                />
              </div>
            </div>

            {error && <div className="form-error">{error}</div>}

            <button className="btn-primary" type="submit" disabled={isLoading}>
              {isLoading ? "Sending…" : "Send reset link"}
            </button>
          </>
        )}

        <p className="auth-form__switch">
          Signed up with only a phone number? Contact <Link to="/support">support</Link> to reset your password.
        </p>
        <p className="auth-form__switch">
          <Link to="/login">Back to log in</Link>
        </p>
      </form>
    </AuthLayout>
  );
}
