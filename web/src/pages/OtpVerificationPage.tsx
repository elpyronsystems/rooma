import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { AuthLayout } from "../components/AuthLayout";
import { verifyOtp, resendCode } from "../api/auth";
import { ApiError } from "../api/apiError";
import "./AuthForms.css";

interface LocationState {
  userId: string;
  email?: string;
  // Arrived from the login page: no code is in flight, so ask for one first.
  needsNewCode?: boolean;
}

const RESEND_WAIT_SECONDS = 60;

export function OtpVerificationPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as LocationState | null;

  const [code, setCode] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [wait, setWait] = useState(state?.needsNewCode ? 0 : RESEND_WAIT_SECONDS);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  // If someone lands here directly without signing up first, there's no
  // userId to verify against, so send them back to start properly.
  if (!state?.userId) {
    navigate("/signup", { replace: true });
    return null;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setNotice(null);

    if (code.trim().length < 5) {
      setFormError("Enter the code from your email");
      return;
    }

    setIsLoading(true);
    try {
      await verifyOtp(state!.userId, code.trim());
      navigate("/login", { replace: true, state: { justVerified: true } });
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleResend() {
    setFormError(null);
    setNotice(null);
    try {
      await resendCode(state!.userId);
      setNotice("A new code is on its way. Check your inbox and spam folder.");
      setWait(RESEND_WAIT_SECONDS);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Couldn't send a new code. Please try again.");
    }
  }

  return (
    <AuthLayout>
      <form className="auth-form" onSubmit={handleSubmit}>
        <h2>Check your email</h2>
        <p className="auth-form__intro">
          {state.needsNewCode
            ? "Your account isn't verified yet. Ask for a new code and enter it here."
            : `We sent a verification code to ${state.email ?? "your email"}. It expires in 10 minutes.`}
        </p>

        <div className="auth-form__fields">
          <div className="field">
            <label htmlFor="code">Verification code</label>
            <input
              id="code"
              className="otp-input"
              type="text"
              autoComplete="one-time-code"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={12}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
              required
            />
          </div>
        </div>

        {formError && <div className="form-error">{formError}</div>}
        {notice && <div className="form-success">{notice}</div>}

        <button className="btn-primary" type="submit" disabled={isLoading}>
          {isLoading ? "Verifying…" : "Verify"}
        </button>

        <p className="auth-form__switch">
          <button type="button" onClick={handleResend} disabled={wait > 0}>
            {wait > 0 ? `Send a new code in ${wait}s` : "Send me a new code"}
          </button>
        </p>
      </form>
    </AuthLayout>
  );
}
