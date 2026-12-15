import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { createSavedSearch, type SavedSearchFilters } from "../api/students";
import { ApiError } from "../api/apiError";
import { describeFilters } from "../pages/SavedSearchesPage";
import "../pages/Engage.css";

/** Saves the current filters and turns on email alerts for new matches. */
export function SaveSearchButton({ filters }: { filters: SavedSearchFilters }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const loc = useLocation();
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    if (!user) { navigate("/login", { state: { redirectTo: loc.pathname } }); return; }
    setState("busy"); setErr(null);
    try { await createSavedSearch(describeFilters(filters).slice(0, 80), filters); setState("done"); }
    catch (e) { setErr(e instanceof ApiError ? e.message : "Couldn't save this search."); setState("idle"); }
  }

  if (state === "done") return <span className="eng-ok">Saved. We'll email you about new matches. <Link to="/saved-searches">Manage</Link></span>;
  return (
    <>
      <button type="button" className="eng-btn eng-btn--ghost" disabled={state === "busy"} onClick={save}>Alert me about new matches</button>
      {err && <span className="eng-err" role="alert">{err}</span>}
    </>
  );
}
