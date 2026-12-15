// Booking, viewing and message notifications by email and SMS.
// Fire-and-forget: nothing here can fail the request that triggered it.
const { sendEmail } = require("./email");
const { sendSms } = require("./sms");
const prisma = require("../config/prisma");

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = (b) => `${b.currency || "GHS"} ${Number(b.totalAmount).toLocaleString("en-GH")}`;
const dates = (b) => (b.checkIn && b.checkOut ? `${String(b.checkIn).slice(0, 10)} to ${String(b.checkOut).slice(0, 10)}` : "dates to be agreed");
const SITE = process.env.WEB_BASE_URL || "https://rooma.elpi.dev";

function wrap(title, lines, link) {
  return `<div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto;">
    <h2 style="color:#2563eb;">Rooma</h2><h3 style="color:#0f1e3d;">${esc(title)}</h3>
    ${lines.map((l) => `<p>${esc(l)}</p>`).join("")}
    ${link ? `<p><a href="${esc(SITE + link)}" style="background:#2563eb;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;">Open Rooma</a></p>` : ""}
    <p style="color:#64748b;font-size:13px;">You get this because of activity on your Rooma account.</p></div>`;
}

async function send(user, { subject, lines, link, sms }) {
  try {
    if (user?.email) await sendEmail({ to: user.email, subject, html: wrap(subject, lines, link), text: lines.join("\n") });
    if (sms && user?.phoneNumber) await sendSms(user.phoneNumber, sms);
  } catch (err) {
    console.error("notify failed:", err.message);
  }
}

async function people(guestId, ownerId) {
  const sel = { select: { id: true, fullName: true, email: true, phoneNumber: true } };
  const [guest, owner] = await Promise.all([
    guestId ? prisma.user.findUnique({ where: { id: guestId }, ...sel }) : null,
    ownerId ? prisma.user.findUnique({ where: { id: ownerId }, ...sel }) : null,
  ]);
  return { guest: guest || null, owner: owner || null };
}

/** event: requested | confirmed | rejected | cancelled */
function bookingEvent(event, booking, listing, extra = {}) {
  setImmediate(async () => {
    try {
      const { guest, owner } = await people(booking.userId, listing.ownerId);
      const title = listing.title;
      if (event === "requested") {
        await send(owner, { subject: `New booking request: ${title}`, lines: [`${guest?.fullName || "A guest"} asked to book ${title} (${dates(booking)}, ${money(booking)}).`, "Please confirm or reject the request."], link: "/owner/bookings", sms: `Rooma: new booking request for ${title}. Open Rooma to reply.` });
        await send(guest, { subject: `We received your request for ${title}`, lines: [`Your request for ${title} (${dates(booking)}) was sent to the provider.`, "You will hear back once they reply."], link: "/bookings" });
      } else if (event === "confirmed") {
        await send(guest, { subject: `Booking confirmed: ${title}`, lines: [`Good news! ${title} confirmed your booking (${dates(booking)}, ${money(booking)}).`, "You can pay for it in the app."], link: "/bookings", sms: `Rooma: your booking for ${title} is confirmed. Open Rooma to pay.` });
      } else if (event === "rejected") {
        await send(guest, { subject: `Booking not accepted: ${title}`, lines: [`${title} could not accept your request (${dates(booking)}).`, "You have not been charged. You can look for another place on Rooma."], link: "/explore", sms: `Rooma: ${title} could not accept your booking request.` });
      } else if (event === "cancelled") {
        const refund = extra.refundAmount > 0 ? `A refund of ${booking.currency || "GHS"} ${Number(extra.refundAmount).toLocaleString("en-GH")} is being processed.` : "";
        await send(guest, { subject: `Booking cancelled: ${title}`, lines: [`Your booking for ${title} (${dates(booking)}) was cancelled.`, refund || "No payment is due."].filter(Boolean), link: "/bookings", sms: `Rooma: booking for ${title} cancelled. ${refund}`.trim() });
        await send(owner, { subject: `Booking cancelled: ${title}`, lines: [`${guest?.fullName || "A guest"} cancelled their booking for ${title} (${dates(booking)}). The dates are free again.`], link: "/owner/bookings" });
      } else if (event === "paid") {
        await send(guest, { subject: `Payment received: ${title}`, lines: [`We received your payment of ${money(booking)} for ${title}. Thank you!`], link: "/bookings", sms: `Rooma: payment received for ${title}. Thank you!` });
        await send(owner, { subject: `Payment received: ${title}`, lines: [`${guest?.fullName || "A guest"} paid ${money(booking)} for ${title}.`], link: "/owner/payments" });
      }
    } catch (err) {
      console.error("bookingEvent failed:", err.message);
    }
  });
}

function viewingEvent(event, viewing, listing) {
  setImmediate(async () => {
    try {
      const { guest, owner } = await people(viewing.userId, listing.ownerId);
      const when = String(viewing.preferredDate).slice(0, 16).replace("T", " ");
      if (event === "requested") {
        await send(owner, { subject: `Viewing request: ${listing.title}`, lines: [`${guest?.fullName || "Someone"} would like to view ${listing.title} on ${when}.`], link: "/viewings", sms: `Rooma: viewing request for ${listing.title}, ${when}.` });
      } else {
        const ok = event === "confirmed";
        await send(guest, { subject: ok ? `Viewing confirmed: ${listing.title}` : `Viewing declined: ${listing.title}`, lines: [ok ? `Your viewing of ${listing.title} on ${when} is confirmed.` : `The provider can't do ${when} for ${listing.title}. Please pick another time.`], link: "/viewings", sms: ok ? `Rooma: viewing of ${listing.title} confirmed for ${when}.` : undefined });
      }
    } catch (err) {
      console.error("viewingEvent failed:", err.message);
    }
  });
}

function newMessageEvent(recipientId, senderName, listingTitle) {
  setImmediate(async () => {
    try {
      const recipient = await prisma.user.findUnique({ where: { id: recipientId }, select: { id: true, fullName: true, email: true, phoneNumber: true } });
      await send(recipient, { subject: `New message about ${listingTitle}`, lines: [`${senderName} sent you a message about ${listingTitle}.`], link: "/messages" });
    } catch (err) {
      console.error("newMessageEvent failed:", err.message);
    }
  });
}

module.exports = { bookingEvent, viewingEvent, newMessageEvent };
