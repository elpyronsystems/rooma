import { useTranslation } from "react-i18next";
import { useState, type FormEvent } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { AuthLayout } from "../components/AuthLayout";
import { PasswordField } from "../components/PasswordField";
import { OAuthButtons } from "../components/OAuthButtons";
import { MfaStep } from "../components/MfaStep";
import { isMfaChallenge, type MfaChallenge } from "../api/mfa";
import { useAuth } from "../context/AuthContext";
import { ApiError } from "../api/apiError";
import { safeRedirect } from "../utils/safeRedirect";
import "./AuthForms.css";

interface LoginLocationState {
  redirectTo?: string;
}

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const redirectTo = safeRedirect((location.state as LoginLocationState | null)?.redirectTo);

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [challenge, setChallenge] = useState<MfaChallenge | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    setIsLoading(true);
    try {
      const result = await login(identifier.trim(), password);
      if (isMfaChallenge(result)) {
        setChallenge(result);
        return;
      }
      navigate(redirectTo, { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.extra?.code === "VERIFY_REQUIRED" && typeof err.extra.userId === "string") {
        navigate("/verify", { state: { userId: err.extra.userId, email: err.extra.email, needsNewCode: true } });
        return;
      }
      setFormError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  if (challenge) {
    return (
      <AuthLayout>
        <div className="auth-form">
          <MfaStep
            challenge={challenge}
            onDone={() => navigate(redirectTo, { replace: true })}
            onExpired={() => {
              setChallenge(null);
              setPassword("");
              setFormError("Your sign-in timed out. Please log in again.");
            }}
          />
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <form className="auth-form" onSubmit={handleSubmit}>
        <h2>{t("auth.loginTitle")}</h2>
        <p className="auth-form__intro">{t("auth.loginIntro")}</p>

        <div className="auth-form__fields">
          <div className="field">
            <label htmlFor="identifier">{t("auth.identifier")}</label>
            <input
              id="identifier"
              type="text"
              placeholder={t("auth.identifierPh")}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="password">{t("auth.password")}</label>
            <PasswordField id="password" value={password} onChange={setPassword} required />
            <Link to="/forgot-password" className="auth-form__forgot">
              {t("auth.forgot")}
            </Link>
          </div>
        </div>

        {formError && <div className="form-error">{formError}</div>}

        <button className="btn-primary" type="submit" disabled={isLoading}>
          {isLoading ? t("auth.loggingIn") : t("auth.loginBtn")}
        </button>

        <p className="auth-form__switch">
          {t("auth.noAccount")} <Link to="/signup">{t("auth.signUpLink")}</Link>
        </p>

        <OAuthButtons redirectTo={redirectTo} />
      </form>
    </AuthLayout>
  );
}
