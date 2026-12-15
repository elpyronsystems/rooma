import { useEffect, useState, type FormEvent } from "react";
import { AdminLayout } from "../components/AdminLayout";
import { useAuth } from "../context/AuthContext";
import {
  getUsers,
  updateUser,
  deleteUser,
  getAdminInvites,
  createAdminInvite,
  cancelAdminInvite,
  type AdminUser,
  type AdminInvite,
} from "../api/admin";
import { PasswordField } from "../components/PasswordField";
import { ApiError } from "../api/apiError";
import type { UserRole } from "../api/types";
import "./AdminUsersPage.css";

const ROLE_OPTIONS: UserRole[] = ["seeker", "landlord", "agent", "hotel_manager", "institution", "real_estate", "tourism_operator", "admin"];
const PROVIDER_ROLES: UserRole[] = ["landlord", "agent", "hotel_manager", "institution", "real_estate", "tourism_operator"];

function InvitePanel() {
  const [invites, setInvites] = useState<AdminInvite[]>([]);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ email: string; url: string; emailSent: boolean } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    getAdminInvites().then(setInvites).catch(() => {});
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setResult(null);
    setCopied(false);
    setBusy(true);
    try {
      const created = await createAdminInvite({ fullName: fullName.trim(), email: email.trim(), currentPassword });
      setResult({ email: created.invite.email, url: created.inviteUrl, emailSent: created.emailSent });
      setFullName("");
      setEmail("");
      setCurrentPassword("");
      setInvites(await getAdminInvites());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't send the invite.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel(id: string) {
    try {
      await cancelAdminInvite(id);
      setInvites(await getAdminInvites());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't cancel the invite.");
    }
  }

  async function copyLink() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const pending = invites.filter((i) => i.status === "pending");

  return (
    <section className="invite-panel">
      <h2>Invite a team member</h2>
      <p className="invite-panel__intro">
        They get an email with a link. On that page they enter the admin access code (give it to them yourself, never by email), choose their own password, then log in. Inviting someone makes them a full admin, so only invite people you trust.
      </p>
      <form className="invite-panel__form" onSubmit={handleSubmit}>
        <input placeholder="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
        <input type="email" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <PasswordField id="inviteCurrentPassword" value={currentPassword} onChange={setCurrentPassword} placeholder="Your password" required />
        <button className="btn-primary" type="submit" disabled={busy}>
          {busy ? "Sending…" : "Send invite"}
        </button>
      </form>
      {error && <p className="admin-status admin-status--error">{error}</p>}
      {result && (
        <div className="invite-panel__result">
          <p>
            {result.emailSent
              ? `Invite emailed to ${result.email}.`
              : `The email to ${result.email} could not be sent. Send them this link yourself:`}
          </p>
          <div className="invite-panel__link">
            <input readOnly value={result.url} onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className="admin-table__action" onClick={copyLink}>
              {copied ? "Copied" : "Copy link"}
            </button>
          </div>
          <p className="invite-panel__note">The link works once and expires in 7 days. Remember to give them the access code separately.</p>
        </div>
      )}
      {pending.length > 0 && (
        <ul className="invite-panel__list">
          {pending.map((i) => (
            <li key={i.id}>
              <span>
                {i.fullName} ({i.email}), waiting. Expires {new Date(i.expiresAt).toLocaleDateString()}
              </span>
              <button type="button" className="admin-table__action admin-table__action--danger" onClick={() => handleCancel(i.id)}>
                Cancel
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function AdminUsersPage() {
  const { user } = useAuth();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || user.role !== "admin") {
      setIsLoading(false);
      return;
    }
    let cancelled = false;

    getUsers()
      .then((data) => {
        if (!cancelled) setUsers(data);
      })
      .catch(() => {
        if (!cancelled) setLoadError("Couldn't load users right now.");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  async function handleRoleChange(target: AdminUser, role: UserRole) {
    setActionError(null);
    setBusyId(target.id);
    try {
      const updated = await updateUser(target.id, { role });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? updated : u)));
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Couldn't update this user.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleApproval(target: AdminUser) {
    setActionError(null);
    setBusyId(target.id);
    try {
      const updated = await updateUser(target.id, { providerApproved: !target.providerApprovedAt });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? updated : u)));
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Couldn't update this provider.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleSuspend(target: AdminUser) {
    setActionError(null);
    setBusyId(target.id);
    try {
      const updated = await updateUser(target.id, { isSuspended: !target.isSuspended });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? updated : u)));
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Couldn't update this user.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(target: AdminUser) {
    if (
      !window.confirm(
        `Permanently delete ${target.fullName}'s account? This can't be undone. This only works for accounts with no listings, bookings, saved listings, or reviews.`
      )
    ) {
      return;
    }

    setActionError(null);
    setBusyId(target.id);
    try {
      await deleteUser(target.id);
      setUsers((prev) => prev.filter((u) => u.id !== target.id));
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Couldn't delete this user.");
    } finally {
      setBusyId(null);
    }
  }

  if (!user || user.role !== "admin") {
    return (
      <AdminLayout>
        <p className="admin-status">This area is for admin accounts only.</p>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <InvitePanel />
      {isLoading && <p className="admin-status">Loading users…</p>}
      {!isLoading && loadError && <p className="admin-status admin-status--error">{loadError}</p>}
      {actionError && <p className="admin-status admin-status--error">{actionError}</p>}

      {!isLoading && !loadError && (
        <div className="admin-table">
          <div className="admin-table__head">
            <span>Name</span>
            <span>Phone / Email</span>
            <span>Role</span>
            <span>Status</span>
            <span>Joined</span>
            <span></span>
          </div>

          {users.map((u) => (
            <div className="admin-table__row" key={u.id}>
              <span className="admin-table__name">{u.fullName}</span>
              <span className="admin-table__contact">
                {u.phoneNumber ?? "-"}
                {u.email && <><br />{u.email}</>}
              </span>
              <span>
                <select
                  value={u.role}
                  disabled={busyId === u.id}
                  onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {r.replace("_", " ")}
                    </option>
                  ))}
                </select>
              </span>
              <span>
                <span className={`admin-badge${u.isSuspended ? " admin-badge--suspended" : " admin-badge--active"}`}>
                  {u.isSuspended ? "Suspended" : "Active"}
                </span>
                {PROVIDER_ROLES.includes(u.role) && (
                  <span className={`admin-badge${u.providerApprovedAt ? " admin-badge--active" : " admin-badge--suspended"}`}>
                    {u.providerApprovedAt ? "Approved" : "Awaiting approval"}
                  </span>
                )}
                {!u.emailVerifiedAt && !u.phoneVerified && <span className="admin-badge admin-badge--suspended">Unverified</span>}
              </span>
              <span className="admin-table__date">
                {new Date(u.createdAt).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })}
              </span>
              <span className="admin-table__actions-group">
                {PROVIDER_ROLES.includes(u.role) && (
                  <button
                    type="button"
                    className="admin-table__action"
                    disabled={busyId === u.id}
                    onClick={() => handleToggleApproval(u)}
                  >
                    {u.providerApprovedAt ? "Revoke approval" : "Approve provider"}
                  </button>
                )}
                <button
                  type="button"
                  className="admin-table__action"
                  disabled={busyId === u.id}
                  onClick={() => handleToggleSuspend(u)}
                >
                  {u.isSuspended ? "Reinstate" : "Suspend"}
                </button>
                <button
                  type="button"
                  className="admin-table__action admin-table__action--danger"
                  disabled={busyId === u.id}
                  onClick={() => handleDelete(u)}
                >
                  Delete
                </button>
              </span>
            </div>
          ))}
        </div>
      )}
    </AdminLayout>
  );
}
