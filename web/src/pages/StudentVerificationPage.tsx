import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Navbar } from "../components/Navbar";
import { useAuth } from "../context/AuthContext";
import { getStudentStatus, startStudentVerification, confirmStudentVerification } from "../api/students";
import { ApiError } from "../api/apiError";
import "./Engage.css";

export function StudentVerificationPage() {
  const { user } = useAuth();
  const [verified, setVerified] = useState<string | null | false>(false);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { if (user) getStudentStatus().then((s) => setVerified(s.verified ? s.schoolEmail ?? "" : false)).catch(() => {}); }, [user]);

  async function start() {
    setBusy(true); setErr(null);
    try { await startStudentVerification(email.trim()); setSent(true); }
    catch (e) { setErr(e instanceof ApiError ? e.message : "Couldn't send the code."); }
    finally { setBusy(false); }
  }
  async function confirm() {
    setBusy(true); setErr(null);
    try { await confirmStudentVerification(code.trim()); setVerified(email.trim().toLowerCase()); }
    catch (e) { setErr(e instanceof ApiError ? e.message : "Couldn't check the code."); }
    finally { setBusy(false); }
  }

  return (
    <div className="eng-page">
      <Navbar />
      <div className="eng-wrap">
        <h1>Student verification</h1>
        <p className="eng-sub">Verify with your school email to see and book hostels that schools keep for their own students.</p>
        {!user && <p><Link to="/login" state={{ redirectTo: "/student-verification" }}>Log in</Link> to verify.</p>}
        {user && verified !== false && (
          <div className="eng-card"><p className="eng-ok">You are verified{verified ? ` as ${verified}` : ""}.</p><p><Link to="/hostels">Browse hostels</Link></p></div>
        )}
        {user && verified === false && (
          <div className="eng-card eng-form">
            {!sent ? (
              <>
                <label htmlFor="school-email">School email (ends in .edu.gh or .ac.gh)</label>
                <input id="school-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@st.ug.edu.gh" />
                <div><button type="button" className="eng-btn" disabled={busy || !email.includes("@")} onClick={start}>{busy ? "Sending…" : "Send code"}</button></div>
              </>
            ) : (
              <>
                <label htmlFor="school-code">Code we sent to {email}</label>
                <input id="school-code" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />
                <div style={{ display: "flex", gap: "0.5rem" }}>
                  <button type="button" className="eng-btn" disabled={busy || code.trim().length < 4} onClick={confirm}>{busy ? "Checking…" : "Verify"}</button>
                  <button type="button" className="eng-btn eng-btn--ghost" onClick={() => { setSent(false); setCode(""); setErr(null); }}>Use another email</button>
                </div>
              </>
            )}
            {err && <p className="eng-err" role="alert">{err}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
