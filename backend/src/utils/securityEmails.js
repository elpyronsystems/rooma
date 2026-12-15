const { sendEmail } = require("./email");

const escapeHtml = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function wrap(title, bodyHtml) {
  return `
    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; color: #0f1e3d;">
      <h2 style="color: #2563eb;">Rooma</h2>
      <h3>${escapeHtml(title)}</h3>
      ${bodyHtml}
      <p style="color: #64748b; font-size: 13px; margin-top: 24px;">If this wasn't you, reset your password straight away and contact Rooma support.</p>
    </div>`;
}

function sendPasswordResetEmail(user, resetUrl) {
  return sendEmail({
    to: user.email,
    subject: "Reset your Rooma password",
    html: wrap(
      "Reset your password",
      `<p>Hi ${escapeHtml(user.fullName)},</p>
       <p>Someone asked to reset the password for your Rooma account. The link below works once and expires in 30 minutes.</p>
       <p><a href="${escapeHtml(resetUrl)}" style="background:#2563eb;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">Choose a new password</a></p>
       <p style="font-size: 13px;">If you didn't ask for this, you can ignore this email. Your password won't change.</p>`
    ),
    text: `Hi ${user.fullName}, reset your Rooma password here (expires in 30 minutes, works once): ${resetUrl}\nIf you didn't ask for this, ignore this email.`,
  });
}

function sendAdminInviteEmail({ email, fullName, inviterName, inviteUrl }) {
  return sendEmail({
    to: email,
    subject: "You're invited to the Rooma admin team",
    html: wrap(
      "Join the Rooma admin team",
      `<p>Hi ${escapeHtml(fullName)},</p>
       <p>${escapeHtml(inviterName)} has invited you to join the Rooma team as an admin.</p>
       <p><a href="${escapeHtml(inviteUrl)}" style="background:#2563eb;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">Accept the invitation</a></p>
       <p style="font-size: 13px;">You will be asked for the admin access code. ${escapeHtml(inviterName)} will give it to you directly, it is never sent by email. Then you choose your own password. The link works once and expires in 7 days.</p>`
    ),
    text: `Hi ${fullName}, ${inviterName} invited you to join the Rooma admin team. Accept here (works once, expires in 7 days): ${inviteUrl}\nYou will need the admin access code, which ${inviterName} gives you directly. Then you choose your own password.`,
  });
}

function sendSecurityNotice(user, title, message) {
  if (!user.email) return Promise.resolve({ sent: false, reason: "no_email" });
  return sendEmail({
    to: user.email,
    subject: `Rooma security notice: ${title}`,
    html: wrap(title, `<p>Hi ${escapeHtml(user.fullName)},</p><p>${escapeHtml(message)}</p>`),
    text: `Hi ${user.fullName}, ${message}\nIf this wasn't you, reset your password and contact Rooma support.`,
  });
}

module.exports = { sendPasswordResetEmail, sendSecurityNotice, sendAdminInviteEmail };
