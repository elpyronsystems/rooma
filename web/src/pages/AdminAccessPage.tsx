import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { AuthLayout } from "../components/AuthLayout";
import { PasswordField } from "../components/PasswordField";
import { useAuth } from "../context/AuthContext";
import { adminGate, adminSignup } from "../api/auth";
import { MfaStep } from "../components/MfaStep";
import { isMfaChallenge, type MfaChallenge } from "../api/mfa";
import { ApiError } from "../api/apiError";
import { passwordProblem } from "../utils/passwordRules";
import "./AuthForms.css";

// No access code lives in this file: anything shipped to the browser is
// public. The server checks the code, and hands back a 15-minute pass that
// admin login and admin signup both require. The pass is kept in memory only.

export function AdminAccessPage() {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [gateToken, setGateToken] = useState<string | null>(null);
  const [step, setStep] = useState<"login" | "signup">("login");
  const [codeInput, setCodeInput] = useState("");

  // Login fields
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");

  // Signup fields
  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [email, setEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");

  const [challenge, setChallenge] = useState<MfaChallenge | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function handleGateSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setIsLoading(true);
    try {
      setGateToken(await adminGate(codeInput.trim()));
      setCodeInput("");
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  function handleExpired(err: unknown): boolean {
    if (err instanceof ApiError && err.statusCode === 403 && /access code first/i.test(err.message)) {
      setGateToken(null);
      setFormError("Your access code pass expired. Enter the code again.");
      return true;
    }
    return false;
  }

  async function handleLoginSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setIsLoading(true);
    try {
      const loggedInUser = await login(identifier.trim(), password, gateToken ?? undefined);
      if (isMfaChallenge(loggedInUser)) {
        // Code and password accepted: fingerprint / face ID is the last step.
        setChallenge(loggedInUser);
        return;
      }
      if (loggedInUser.role !== "admin") {
        setFormError("This account doesn't have admin access.");
        return;
      }
      navigate("/admin", { replace: true });
    } catch (err) {
      if (!handleExpired(err)) setFormError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleSignupSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const errors: Record<string, string> = {};
    if (fullName.trim().length < 2) errors.fullName = "Enter your full name";
    if (!/^0\d{9}$/.test(phoneNumber.trim())) errors.phoneNumber = "Enter a valid 10-digit number, e.g. 0244000000";
    const pwProblem = passwordProblem(signupPassword);
    if (pwProblem) errors.password = pwProblem;
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setIsLoading(true);
    try {
      const userId = await adminSignup({
        fullName: fullName.trim(),
        phoneNumber: phoneNumber.trim(),
        password: signupPassword,
        email: email.trim(),
        gateToken: gateToken ?? "",
      });
      navigate("/verify", { state: { userId, email: email.trim() } });
    } catch (err) {
      if (!handleExpired(err)) setFormError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  if (challenge) {
    return (
      <AuthLayout variant="admin">
        <div className="auth-form">
          <MfaStep
            challenge={challenge}
            onDone={() => navigate("/admin", { replace: true })}
            onExpired={() => {
              setChallenge(null);
              setGateToken(null);
              setPassword("");
              setFormError("Your sign-in timed out. Enter the access code again.");
            }}
          />
        </div>
      </AuthLayout>
    );
  }

  if (!gateToken) {
    return (
      <AuthLayout variant="admin">
        <form className="auth-form" onSubmit={handleGateSubmit}>
          <h2>Admin Access</h2>
          <p className="auth-form__intro">This area is for the Rooma team only. Enter your admin access code to continue.</p>
          <div className="auth-form__fields">
            <div className="field">
              <label htmlFor="accessCode">Admin access code</label>
              <input
                id="accessCode"
                type="password"
                autoComplete="off"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                required
              />
            </div>
          </div>
          {formError && <div className="form-error">{formError}</div>}
          <button className="btn-primary" type="submit" disabled={isLoading}>
            {isLoading ? "Please wait…" : "Continue"}
          </button>
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout variant="admin">
      {(
        <form className="auth-form" onSubmit={step === "login" ? handleLoginSubmit : handleSignupSubmit}>
          <h2>{step === "login" ? "Admin Login" : "Create Admin Account"}</h2>
          <p className="auth-form__intro">
            {step === "login" ? "Log in with an existing admin account." : "Self-provision a new admin account."}
          </p>

          {step === "login" ? (
            <div className="auth-form__fields">
              <div className="field">
                <label htmlFor="identifier">Phone number, email, or full name</label>
                <input id="identifier" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
              </div>
              <div className="field">
                <label htmlFor="password">Password</label>
                <PasswordField id="password" value={password} onChange={setPassword} required />
              </div>
            </div>
          ) : (
            <div className="auth-form__fields">
              <div className="field">
                <label htmlFor="fullName">Full name</label>
                <input id="fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                {fieldErrors.fullName && <span className="field__error">{fieldErrors.fullName}</span>}
              </div>
              <div className="field">
                <label htmlFor="phoneNumber">Phone number</label>
                <input id="phoneNumber" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} required />
                {fieldErrors.phoneNumber && <span className="field__error">{fieldErrors.phoneNumber}</span>}
              </div>
              <div className="field">
                <label htmlFor="email">Email</label>
                <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <div className="field">
                <label htmlFor="signupPassword">Password</label>
                <PasswordField id="signupPassword" value={signupPassword} onChange={setSignupPassword} required />
                {fieldErrors.password && <span className="field__error">{fieldErrors.password}</span>}
              </div>
            </div>
          )}

          {formError && <div className="form-error">{formError}</div>}

          <button className="btn-primary" type="submit" disabled={isLoading}>
            {isLoading ? "Please wait…" : step === "login" ? "Log in" : "Create account"}
          </button>

          <p className="auth-form__switch">
            {step === "login" ? (
              <button type="button" onClick={() => { setStep("signup"); setFormError(null); }}>
                Need to create an admin account instead?
              </button>
            ) : (
              <button type="button" onClick={() => { setStep("login"); setFormError(null); }}>
                Already have an admin account? Log in
              </button>
            )}
          </p>
        </form>
      )}
    </AuthLayout>
  );
}
