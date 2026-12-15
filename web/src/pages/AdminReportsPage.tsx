import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AdminLayout } from "../components/AdminLayout";
import { getAdminReports, reviewReport, REPORT_REASONS, type AdminReport } from "../api/reports";
import "./AdminUsersPage.css";

const FILTERS = ["open", "resolved", "dismissed"] as const;
const reasonLabel = (v: string) => REPORT_REASONS.find((r) => r.value === v)?.label ?? v;

export function AdminReportsPage() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("open");
  const [items, setItems] = useState<AdminReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await getAdminReports());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load reports.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function act(id: string, status: "resolved" | "dismissed", takeDown = false) {
    try {
      await reviewReport(id, status, takeDown);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't update that report.");
    }
  }

  const shown = items.filter((r) => r.status === filter);

  return (
    <AdminLayout>
      <h2>Reports</h2>
      <p style={{ color: "var(--color-ink-muted)", margin: "0.25rem 0 1rem" }}>
        Listings flagged by signed-in users. Taking a listing down hides it from everyone until an admin restores it.
      </p>
      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem", flexWrap: "wrap" }}>
        {FILTERS.map((f) => (
          <button key={f} type="button" className={`admin-table__action${f === filter ? " admin-table__action--on" : ""}`} onClick={() => setFilter(f)} aria-pressed={f === filter}>
            {f[0].toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>
      {error && <p role="alert" style={{ color: "var(--color-error)" }}>{error}</p>}
      {loading && <p>Loading…</p>}
      {!loading && shown.length === 0 && <p>No {filter} reports.</p>}
      <div style={{ display: "grid", gap: "1rem" }}>
        {shown.map((r) => (
          <article key={r.id} style={{ border: "1px solid var(--color-line)", borderRadius: "var(--radius)", padding: "1rem 1.25rem", background: "var(--color-surface)" }}>
            <strong>{reasonLabel(r.reason)}</strong>
            {r.details && <p style={{ margin: "0.5rem 0" }}>“{r.details}”</p>}
            <p style={{ color: "var(--color-ink-muted)", fontSize: "0.85rem" }}>
              {r.listing ? <Link to={`/listings/${r.listing.id}`}>{r.listing.title}</Link> : "Listing removed"}
              {r.listing?.owner ? ` · by ${r.listing.owner}` : ""}
              {r.listing ? ` · now ${r.listing.status}` : ""} · reported by {r.reporter} · {new Date(r.createdAt).toLocaleDateString()}
            </p>
            {r.status === "open" && (
              <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.75rem", flexWrap: "wrap" }}>
                <button type="button" className="admin-table__action admin-table__action--danger" onClick={() => act(r.id, "resolved", true)}>Take listing down</button>
                <button type="button" className="admin-table__action" onClick={() => act(r.id, "resolved")}>Mark resolved</button>
                <button type="button" className="admin-table__action" onClick={() => act(r.id, "dismissed")}>Dismiss</button>
              </div>
            )}
          </article>
        ))}
      </div>
    </AdminLayout>
  );
}
