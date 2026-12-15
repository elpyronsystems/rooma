/**
 * SMS through Hubtel (https://developers.hubtel.com). Not configured until
 * these are set, and then every send is a quiet no-op:
 *   HUBTEL_CLIENT_ID, HUBTEL_CLIENT_SECRET, HUBTEL_SENDER (max 11 characters)
 * Failures are logged and returned, never thrown.
 */
function toInternational(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (/^0\d{9}$/.test(digits)) return `233${digits.slice(1)}`;
  if (/^233\d{9}$/.test(digits)) return digits;
  return null;
}

async function sendSms(to, content) {
  const id = process.env.HUBTEL_CLIENT_ID;
  const secret = process.env.HUBTEL_CLIENT_SECRET;
  const from = process.env.HUBTEL_SENDER;
  if (!id || !secret || !from) return { sent: false, reason: "not_configured" };
  const number = toInternational(to);
  if (!number) return { sent: false, reason: "bad_number" };
  try {
    const res = await fetch("https://sms.hubtel.com/v1/messages/send", {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ From: from.slice(0, 11), To: number, Content: String(content).slice(0, 300) }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      console.error(`Hubtel rejected SMS: HTTP ${res.status}`);
      return { sent: false, reason: `HTTP ${res.status}` };
    }
    return { sent: true };
  } catch (err) {
    console.error("Failed to send SMS:", err.message);
    return { sent: false, reason: err.message };
  }
}

module.exports = { sendSms, toInternational };
