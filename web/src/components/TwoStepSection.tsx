import { useCallback, useEffect, useState, type FormEvent } from "react";
import QRCode from "qrcode";
import { startRegistration, platformAuthenticatorIsAvailable } from "@simplewebauthn/browser";
import { PasswordField } from "./PasswordField";
import * as mfaApi from "../api/mfa";
import type { MfaStatus } from "../api/mfa";
import { ApiError } from "../api/apiError";
import "./TwoStepSection.css";

function deviceLabel(): string {
  const ua = navigator.userAgent;
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : "this device";
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  return `${browser} on ${os}`;
}

function when(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" }) : "never";
}

/** Settings for the second sign-in step: fingerprint / face ID, authenticator app, recovery codes. */
export function TwoStepSection({ hasPassword }: { hasPassword: boolean }) {
  const [status, setStatus] = useState<MfaStatus | null>(null);
  const [canPasskey, setCanPasskey] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [totp, setTotp] = useState<{ secret: string; qr: string } | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);

  const load = useCallback(async () => {
    try {
      setStatus(await mfaApi.getMfaStatus());
    } catch {
      setError("Couldn't load your sign-in settings.");
    }
  }, []);

  useEffect(() => {
    load();
    platformAuthenticatorIsAvailable().then(setCanPasskey).catch(() => setCanPasskey(false));
  }, [load]);

  function reset() {
    setError(null);
    setMessage(null);
  }

  function needPassword(): boolean {
    if (hasPassword && !password) {
      setError("Enter your password first to change these settings.");
      return true;
    }
    return false;
  }

  async function run(fn: () => Promise<void>, fallback: string) {
    reset();
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      if (err instanceof ApiError) setError(err.message);
      else if (err instanceof Error && (err.name === "NotAllowedError" || err.name === "AbortError")) setError("That was cancelled. Try again when you're ready.");
      else setError(fallback);
    } finally {
      setBusy(false);
    }
  }

  const addPasskey = () => {
    if (needPassword()) return;
    run(async () => {
      const { options, challengeToken } = await mfaApi.passkeyRegisterOptions(password || undefined);
      const attestation = await startRegistration({ optionsJSON: options });
      const res = await mfaApi.passkeyRegister(challengeToken, attestation, deviceLabel());
      if (res.recoveryCodes) setCodes(res.recoveryCodes);
      setMessage("Fingerprint or face ID is on for this device.");
      await load();
    }, "We couldn't set up fingerprint or face ID on this device.");
  };

  const removePasskey = (id: string) => {
    if (needPassword()) return;
    run(async () => {
      await mfaApi.removePasskey(id, password || undefined);
      setMessage("Removed.");
      await load();
    }, "Couldn't remove it. Please try again.");
  };

  const startTotp = () => {
    if (needPassword()) return;
    run(async () => {
      const res = await mfaApi.totpSetup(password || undefined);
      setTotp({ secret: res.secret, qr: await QRCode.toDataURL(res.otpauthUrl, { margin: 1, width: 220 }) });
      setTotpCode("");
    }, "Couldn't start the set-up. Please try again.");
  };

  function confirmTotp(event: FormEvent) {
    event.preventDefault();
    run(async () => {
      const res = await mfaApi.totpEnable(totpCode.trim());
      if (res.recoveryCodes) setCodes(res.recoveryCodes);
      setTotp(null);
      setMessage("Authenticator app is on.");
      await load();
    }, "Couldn't confirm that code. Please try again.");
  }

  const turnOffTotp = () => {
    if (needPassword()) return;
    run(async () => {
      await mfaApi.totpDisable(password || undefined);
      setMessage("Authenticator app is off.");
      await load();
    }, "Couldn't turn it off. Please try again.");
  };

  const newCodes = () => {
    if (needPassword()) return;
    run(async () => {
      const res = await mfaApi.regenerateRecoveryCodes(password || undefined);
      setCodes(res.recoveryCodes);
      await load();
    }, "Couldn't make new codes. Please try again.");
  };

  if (!status) return <section className="security-card"><h2>Two-step sign-in</h2><p>{error ?? "Loading…"}</p></section>;
  if (!status.available) return null;

  const passkeyOnly = status.passkeyOnly;
  const anyOn = status.authenticatorApp || status.passkeys.length > 0;

  return (
    <section className="security-card two-step">
      <h2>Two-step sign-in</h2>
      <p>
        {passkeyOnly
          ? "After the access code and your password, confirm with the fingerprint or face ID on your phone or laptop. Once a device is added, it is required every time you open the admin panel."
          : anyOn
          ? "After your password, we ask for one more check. Use the fingerprint or face ID on your phone or laptop, or a code from an authenticator app."
          : "Add a second check after your password. It's quick: a fingerprint or face ID, or a code from an authenticator app if your device doesn't have those."}
      </p>

      {hasPassword && (
        <div className="field">
          <label htmlFor="mfa-password">Your password (needed to change these settings)</label>
          <PasswordField id="mfa-password" value={password} onChange={setPassword} />
        </div>
      )}

      <h3 className="two-step__h">Fingerprint or face ID</h3>
      {status.passkeys.length > 0 && (
        <ul className="two-step__list">
          {status.passkeys.map((p) => (
            <li key={p.id}>
              <span>
                <strong>{p.deviceName}</strong>
                <small>Added {when(p.createdAt)} · last used {when(p.lastUsedAt)}</small>
              </span>
              <button type="button" className="two-step__btn two-step__btn--quiet" onClick={() => removePasskey(p.id)} disabled={busy}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      {canPasskey ? (
        <button type="button" className="two-step__btn" onClick={addPasskey} disabled={busy}>
          {status.passkeys.length > 0 ? "Add another device" : "Use fingerprint or face ID on this device"}
        </button>
      ) : (
        <p className="two-step__note">
          {passkeyOnly
            ? "This device can't use fingerprint or face ID. Open this page on a phone or laptop that has it."
            : "This device can't use fingerprint or face ID, so use the authenticator app below."}
        </p>
      )}

      {!passkeyOnly && (
        <>
      <h3 className="two-step__h">Authenticator app</h3>
      {status.authenticatorApp && !totp ? (
        <div className="two-step__row">
          <span className="two-step__on">On</span>
          <button type="button" className="two-step__btn two-step__btn--quiet" onClick={turnOffTotp} disabled={busy}>Turn off</button>
        </div>
      ) : totp ? (
        <form onSubmit={confirmTotp} className="two-step__setup">
          <p>Scan this with Google Authenticator, Microsoft Authenticator or any similar app, then enter the 6-digit code it shows.</p>
          <img src={totp.qr} alt="QR code to add Rooma to your authenticator app" width={220} height={220} />
          <p className="two-step__note">Can't scan? Type this key into your app: <code>{totp.secret}</code></p>
          <div className="field">
            <label htmlFor="totp-code">6-digit code</label>
            <input id="totp-code" inputMode="numeric" autoComplete="one-time-code" placeholder="123456" value={totpCode} onChange={(e) => setTotpCode(e.target.value)} required />
          </div>
          <div className="two-step__row">
            <button className="two-step__btn" type="submit" disabled={busy || totpCode.trim().length !== 6}>Turn on</button>
            <button type="button" className="two-step__btn two-step__btn--quiet" onClick={() => setTotp(null)}>Cancel</button>
          </div>
        </form>
      ) : (
        <button type="button" className="two-step__btn" onClick={startTotp} disabled={busy}>Set up authenticator app</button>
      )}

        </>
      )}

      {anyOn && (
        <>
          <h3 className="two-step__h">Recovery codes</h3>
          <p className="two-step__note">
            {status.recoveryCodesLeft} unused. Each works once if you lose your phone.
          </p>
          <button type="button" className="two-step__btn two-step__btn--quiet" onClick={newCodes} disabled={busy}>Make new recovery codes</button>
        </>
      )}

      {codes && (
        <div className="two-step__codes" role="alert">
          <strong>Save these recovery codes now. We won't show them again.</strong>
          <ul>{codes.map((c) => <li key={c}><code>{c}</code></li>)}</ul>
          <div className="two-step__row">
            <button type="button" className="two-step__btn" onClick={() => navigator.clipboard?.writeText(codes.join("\n"))}>Copy</button>
            <button type="button" className="two-step__btn two-step__btn--quiet" onClick={() => setCodes(null)}>I've saved them</button>
          </div>
        </div>
      )}

      {message && <div className="form-success" role="status">{message}</div>}
      {error && <div className="form-error" role="alert">{error}</div>}
    </section>
  );
}
