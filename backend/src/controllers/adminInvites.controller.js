const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const prisma = require("../config/prisma");
const { recordAudit } = require("../utils/audit");
const { newOpaqueToken, hashToken } = require("../utils/sessions");
const { passwordWeakness } = require("../utils/passwordPolicy");
const { sendAdminInviteEmail } = require("../utils/securityEmails");
const { BCRYPT_ROUNDS } = require("../config/security");

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const INVALID_LINK = "This invite link is invalid, has expired or was already used. Ask the admin who invited you for a new one.";

function safeEqual(a, b) {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function statusOf(invite) {
  if (invite.usedAt) return "accepted";
  if (invite.revokedAt) return "cancelled";
  if (invite.expiresAt < new Date()) return "expired";
  return "pending";
}

async function findUsableInvite(token) {
  const invite = await prisma.adminInvite.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!invite || statusOf(invite) !== "pending") return null;
  return invite;
}

/** POST /api/admin/invites  (admin, password asked again) */
async function createInvite(req, res, next) {
  try {
    const { fullName, email } = req.body;

    const taken = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
    if (taken) return res.status(409).json({ error: "An account with that email already exists." });

    // One live invite per email: a new one replaces the old.
    await prisma.adminInvite.updateMany({
      where: { email, usedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    const token = newOpaqueToken();
    const invite = await prisma.adminInvite.create({
      data: {
        email,
        fullName,
        tokenHash: hashToken(token),
        invitedById: req.user.id,
        expiresAt: new Date(Date.now() + INVITE_TTL_MS),
      },
    });

    // The token sits after the # so it is never sent to a web server or logged.
    const base = (process.env.FRONTEND_URL || "").replace(/\/$/, "");
    const inviteUrl = `${base}/admin-invite#token=${encodeURIComponent(token)}`;

    const inviter = await prisma.user.findUnique({ where: { id: req.user.id }, select: { fullName: true } });
    const mail = await sendAdminInviteEmail({
      email,
      fullName,
      inviterName: inviter?.fullName || "A Rooma admin",
      inviteUrl,
    }).catch(() => ({ sent: false }));

    await recordAudit({
      actorId: req.user.id,
      action: "admin.invite_created",
      entityType: "admin_invite",
      entityId: invite.id,
      metadata: { ip: req.ip, email },
    }).catch(() => {});

    // The link is returned to the inviting admin too, so they can send it
    // themselves (WhatsApp, for example) if the email does not arrive.
    res.status(201).json({
      invite: { id: invite.id, email, fullName, expiresAt: invite.expiresAt, status: "pending" },
      inviteUrl,
      emailSent: Boolean(mail?.sent),
    });
  } catch (err) {
    next(err);
  }
}

/** GET /api/admin/invites */
async function listInvites(req, res, next) {
  try {
    const rows = await prisma.adminInvite.findMany({ orderBy: { createdAt: "desc" }, take: 50 });
    res.json(
      rows.map((i) => ({
        id: i.id,
        email: i.email,
        fullName: i.fullName,
        expiresAt: i.expiresAt,
        createdAt: i.createdAt,
        status: statusOf(i),
      }))
    );
  } catch (err) {
    next(err);
  }
}

/** DELETE /api/admin/invites/:id : cancels a pending invite. */
async function revokeInvite(req, res, next) {
  try {
    const result = await prisma.adminInvite.updateMany({
      where: { id: req.params.id, usedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (result.count !== 1) return res.status(404).json({ error: "That invite is not pending." });
    await recordAudit({
      actorId: req.user.id,
      action: "admin.invite_cancelled",
      entityType: "admin_invite",
      entityId: req.params.id,
      metadata: { ip: req.ip },
    }).catch(() => {});
    res.json({ message: "Invite cancelled." });
  } catch (err) {
    next(err);
  }
}

/** POST /api/auth/admin-invite/check : lets the invite page greet the person. */
async function checkInvite(req, res, next) {
  try {
    const invite = await findUsableInvite(req.body.token);
    if (!invite) return res.status(400).json({ error: INVALID_LINK });
    res.json({ fullName: invite.fullName, email: invite.email });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/admin-invite/accept
 * Needs the invite link AND the admin access code. The invited person picks
 * their own password. The email on the invite counts as verified, because
 * the link was sent to it. A wrong code never uses up the invite.
 */
async function acceptInvite(req, res, next) {
  try {
    const { token, accessCode, password } = req.body;

    const adminCode = process.env.ADMIN_ACCESS_CODE || "";
    if (adminCode.length < 16) {
      return res.status(403).json({ error: "Admin access is not available." });
    }
    if (!safeEqual(accessCode, adminCode)) {
      await recordAudit({ action: "auth.admin_gate_failed", entityType: "user", metadata: { ip: req.ip, via: "invite" } }).catch(() => {});
      return res.status(403).json({ error: "Invalid access code" });
    }

    const invite = await findUsableInvite(token);
    if (!invite) return res.status(400).json({ error: INVALID_LINK });

    const taken = await prisma.user.findFirst({ where: { email: { equals: invite.email, mode: "insensitive" } } });
    if (taken) return res.status(409).json({ error: "An account with this email already exists. Log in instead." });

    const weakness = await passwordWeakness(password, { fullName: invite.fullName, email: invite.email });
    if (weakness) {
      return res.status(400).json({ error: "Validation failed", issues: [{ field: "password", message: weakness }] });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    const user = await prisma.$transaction(async (tx) => {
      // Claim the invite first, in one atomic step, so two clicks can't both win.
      const claimed = await tx.adminInvite.updateMany({
        where: { id: invite.id, usedAt: null, revokedAt: null },
        data: { usedAt: new Date() },
      });
      if (claimed.count !== 1) return null;
      return tx.user.create({
        data: {
          fullName: invite.fullName,
          email: invite.email,
          passwordHash,
          role: "admin",
          emailVerifiedAt: new Date(),
          passwordChangedAt: new Date(),
        },
      });
    });
    if (!user) return res.status(400).json({ error: INVALID_LINK });

    await recordAudit({
      actorId: user.id,
      action: "admin.invite_accepted",
      entityType: "user",
      entityId: user.id,
      metadata: { ip: req.ip, inviteId: invite.id, invitedBy: invite.invitedById },
    }).catch(() => {});

    res.status(201).json({ message: "Your admin account is ready. Enter the access code and log in." });
  } catch (err) {
    next(err);
  }
}

module.exports = { createInvite, listInvites, revokeInvite, checkInvite, acceptInvite };
