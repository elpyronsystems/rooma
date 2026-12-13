/**
 * Transactional email via Resend (https://resend.com), using its REST API
 * through Node's built-in fetch, so no extra dependency is needed.
 *
 * Env vars:
 *   RESEND_API_KEY  Resend API key (sending access)
 *   MAIL_FROM       e.g. "Rooma <noreply@mail.elpi.dev>"; the domain must be verified in Resend
 *
 * Failures are logged and returned, never thrown: a broken email send must
 * not break the request that triggered it.
 */
const RESEND_URL = "https://api.resend.com/emails";

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

async function sendEmail({ to, subject, html, text }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;

  if (!apiKey || !from) {
    console.warn("RESEND_API_KEY or MAIL_FROM is not set; skipping email send.");
    return { sent: false, reason: "not_configured" };
  }

  try {
    const res = await fetch(RESEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to: Array.isArray(to) ? to : [to], subject, html, text }),
      signal: AbortSignal.timeout(10000),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const reason = body.message || `HTTP ${res.status}`;
      console.error(`Resend rejected email to ${to}: ${reason}`);
      return { sent: false, reason };
    }
    return { sent: true, id: body.id };
  } catch (err) {
    console.error(`Failed to send email to ${to}:`, err.message);
    return { sent: false, reason: err.message };
  }
}

async function sendOtpEmail(toEmail, fullName, code) {
  const name = fullName || "there";
  return sendEmail({
    to: toEmail,
    subject: "Your Rooma verification code",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto;">
        <h2 style="color: #2563eb;">Rooma</h2>
        <p>Hi ${escapeHtml(name)},</p>
        <p>Your verification code is:</p>
        <p style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #0f1e3d;">${escapeHtml(code)}</p>
        <p style="color: #64748b; font-size: 14px;">This code expires in 10 minutes. If you didn't request this, you can safely ignore this email.</p>
      </div>`,
    text: `Hi ${name}, your Rooma verification code is ${code}. This code expires in 10 minutes.`,
  });
}

module.exports = { sendEmail, sendOtpEmail };
