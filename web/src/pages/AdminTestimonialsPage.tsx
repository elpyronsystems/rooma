import { useCallback, useEffect, useState } from "react";
import { AdminLayout } from "../components/AdminLayout";
import { getAdminTestimonials, reviewTestimonial, type AdminTestimonial } from "../api/testimonials";
import "./AdminUsersPage.css";

const FILTERS = ["pending", "approved", "rejected"] as const;

export function AdminTestimonialsPage() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("pending");
  const [items, setItems] = useState<AdminTestimonial[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await getAdminTestimonials(filter));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load testimonials.");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  async function review(id: string, status: "approved" | "rejected") {
    try {
      await reviewTestimonial(id, status);
      setItems((prev) => prev.filter((t) => t.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't update that testimonial.");
    }
  }

  return (
    <AdminLayout>
      <h2>Testimonials</h2>
      <p style={{ color: "var(--color-ink-muted)", margin: "0.25rem 0 1rem" }}>
        Only approved testimonials appear on the landing page. People are shown by first name and last initial.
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
      {!loading && items.length === 0 && <p>No {filter} testimonials.</p>}

      <div style={{ display: "grid", gap: "1rem" }}>
        {items.map((t) => (
          <article key={t.id} style={{ border: "1px solid var(--color-line)", borderRadius: "var(--radius)", padding: "1rem 1.25rem", background: "var(--color-surface)" }}>
            <div style={{ color: "var(--color-star)" }} aria-label={`${t.rating} out of 5 stars`}>{"★".repeat(t.rating)}{"☆".repeat(5 - t.rating)}</div>
            <p style={{ margin: "0.5rem 0" }}>“{t.quote}”</p>
            <p style={{ color: "var(--color-ink-muted)", fontSize: "0.85rem" }}>
              {t.user.fullName} · {t.user.role} · {new Date(t.createdAt).toLocaleDateString()}
            </p>
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.75rem" }}>
              {t.status !== "approved" && <button type="button" className="admin-table__action" onClick={() => review(t.id, "approved")}>Approve</button>}
              {t.status !== "rejected" && <button type="button" className="admin-table__action admin-table__action--danger" onClick={() => review(t.id, "rejected")}>Reject</button>}
            </div>
          </article>
        ))}
      </div>
    </AdminLayout>
  );
}
