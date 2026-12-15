import { useState, type FormEvent } from "react";
import { startAuthentication, browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { useAuth } from "../context/AuthContext";
import * as mfaApi from "../api/mfa";
import type { MfaChallenge } from "../api/mfa";
import { ApiError } from "../api/apiError";
import "./MfaStep.css";

interface MfaStepProps {
  challenge: MfaChallenge;
  onDone: () => void;
  onExpired: () => void;
}

/**
 * Second step of signing in: fingerprint or face ID when the account and this
 * device have it, otherwise the 6-digit code from an authenticator app (or a
 * one-time recovery code).
 */
export function MfaStep({ challenge, onDone, onExpired }: MfaStepProps) {
  const { finishMfaWithCode, finishMfaWithPasskey } = useAuth();
  const canUsePasskey = challenge.methods.passkey && browserSupportsWebAuthn();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [useRecovery, setUseRecovery] = useState(!challenge.methods.authenticatorApp);

  function handleError(err: unknown, fallback: string) {
    if (err instanceof ApiError && err.extra?.code === "MFA_EXPIRED") {
      onExpired();
      return;
    }
    if (err instanceof ApiError) return setError(err.message);
    // The person closed the fingerprint / face ID prompt.
    if (err instanceof Error && (err.name === "NotAllowedError" || err.name === "AbortError")) {
      return setError("That was cancelled. Try again, or use a code instead.");
    }
    setError(fallback);
  }

  async function handlePasskey() {
    setError(null);
    setBusy(true);
    try {
      const { options, challengeToken } = await mfaApi.loginPasskeyOptions(challenge.mfaToken);
      const assertion = await startAuthentication({ optionsJSON: options });
      await finishMfaWithPasskey(challenge.mfaToken, challengeToken, assertion);
      onDone();
    } catch (err) {
      handleError(err, "We couldn't use your fingerprint or face ID. Try again, or use a code instead.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCode(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await finishMfaWithCode(challenge.mfaToken, code.trim());
      onDone();
    } catch (err) {
      handleError(err, "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mfa-step">
      <h2>One more step</h2>
      <p className="mfa-step__intro">Confirm it's really you to finish logging in.</p>

      {canUsePasskey && (
        <button className="btn-primary mfa-step__passkey" type="button" onClick={handlePasskey} disabled={busy}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 11c0 3-1 5-2.5 7M8 14c0 1.5-.3 2.6-.8 3.6M16 12.5c0 2.6-.6 4.7-1.6 6.5M5 11a7 7 0 0 1 12.6-4.2M19 11c0 .9 0 1.7-.1 2.5M9 11a3 3 0 0 1 6 0" />
          </svg>
          {busy ? "Waiting…" : "Use fingerprint or face ID"}
        </button>
      )}

      {challenge.methods.passkey && !canUsePasskey && (
        <p className="mfa-step__note">This device can't use fingerprint or face ID. Use a code below instead.</p>
      )}

      {(challenge.methods.authenticatorApp || useRecovery || !canUsePasskey) && (
        <form onSubmit={handleCode} className="mfa-step__form">
          {canUsePasskey && <p className="mfa-step__or">or</p>}
          <div className="field">
            <label htmlFor="mfa-code">
              {useRecovery ? "Recovery code" : "6-digit code from your authenticator app"}
            </label>
            <input
              id="mfa-code"
              type="text"
              inputMode={useRecovery ? "text" : "numeric"}
              autoComplete="one-time-code"
              placeholder={useRecovery ? "XXXXX-XXXXX" : "123456"}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
          </div>
          <button className="btn-primary" type="submit" disabled={busy || code.trim().length < 6}>
            {busy ? "Checking…" : "Confirm"}
          </button>
          {challenge.methods.authenticatorApp && (
            <button type="button" className="mfa-step__link" onClick={() => { setUseRecovery((v) => !v); setCode(""); setError(null); }}>
              {useRecovery ? "Use my authenticator app instead" : "Lost your phone? Use a recovery code"}
            </button>
          )}
        </form>
      )}

      {error && <div className="form-error" role="alert">{error}</div>}
    </div>
  );
}
