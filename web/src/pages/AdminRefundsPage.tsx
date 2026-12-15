import { useCallback, useEffect, useState } from "react";
import { AdminLayout } from "../components/AdminLayout";
import { getAdminRefunds, markRefundProcessed, type AdminRefund } from "../api/engagement";

export function AdminRefundsPage() {
  const [items, setItems] = useState<AdminRefund[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    try { setItems(await getAdminRefunds()); } catch { setErr("Couldn't load refunds."); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function done(id: string) {
    if (!window.confirm("Mark this refund as sent? Do this only after you have paid the guest back.")) return;
    try { await markRefundProcessed(id); await load(); } catch { setErr("Couldn't update that refund."); }
  }

  return (
    <AdminLayout>
      <h2>Refunds</h2>
      <p style={{ color: "var(--color-ink-muted)" }}>Cancelled paid bookings that are owed money back. Send the money from Paystack or Mobile Money, then mark it as sent.</p>
      {err && <p role="alert" style={{ color: "var(--color-error)" }}>{err}</p>}
      {loading && <p>Loading…</p>}
      {!loading && items.length === 0 && <p>No refunds waiting.</p>}
      <div style={{ display: "grid", gap: "0.75rem" }}>
        {items.map((r) => (
          <article key={r.id} style={{ border: "1px solid var(--color-line)", borderRadius: "var(--radius)", padding: "1rem", background: "var(--color-surface)" }}>
            <strong>{r.currency} {parseFloat(r.refundAmount).toLocaleString()}</strong> · {r.refundStatus}
            <p style={{ margin: "0.25rem 0", color: "var(--color-ink-muted)", fontSize: "0.9rem" }}>
              {r.listing?.title} · {r.user?.fullName}{r.user?.phoneNumber ? ` · ${r.user.phoneNumber}` : ""}
            </p>
            {r.refundStatus === "pending" && <button type="button" className="admin-table__action" onClick={() => done(r.id)}>Mark as sent</button>}
          </article>
        ))}
      </div>
    </AdminLayout>
  );
}
