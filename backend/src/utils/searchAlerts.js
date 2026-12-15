// Emails people whose saved search matches a newly live listing.
// Fire-and-forget; one email per search per hour at most, so a bulk upload doesn't flood anyone.
const prisma = require("../config/prisma");
const { sendEmail } = require("./email");

const SITE = process.env.WEB_BASE_URL || "https://rooma.elpi.dev";
const HOUR = 60 * 60 * 1000;
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function haversineKm(lat1, lng1, lat2, lng2) {
  const r = (d) => (d * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

/** Does this listing satisfy the saved filters? Same meaning as the search page. */
function matchesFilters(f, l) {
  if (f.type && l.type !== f.type) return false;
  const price = Number(l.price);
  if (f.minPrice !== undefined && price < f.minPrice) return false;
  if (f.maxPrice !== undefined && price > f.maxPrice) return false;
  if (f.search && !String(l.title).toLowerCase().includes(String(f.search).toLowerCase())) return false;
  if (f.universityId && l.hostelDetails?.universityId !== f.universityId) return false;
  if (f.amenities) {
    const want = String(f.amenities).split(",").map((a) => a.trim()).filter(Boolean);
    const have = l.hotelDetails?.amenities || [];
    if (!want.every((a) => have.includes(a))) return false;
  }
  if (f.bedrooms !== undefined) {
    const beds = l.rentalDetails?.bedrooms ?? l.saleDetails?.bedrooms;
    if (beds === undefined || beds === null || beds < f.bedrooms) return false;
  }
  if (f.furnished === "true" && l.rentalDetails?.furnished !== true) return false;
  if (f.lat !== undefined && f.lng !== undefined) {
    if (l.latitude == null || l.longitude == null) return false;
    if (haversineKm(f.lat, f.lng, Number(l.latitude), Number(l.longitude)) > (f.radiusKm ?? 25)) return false;
  }
  return true;
}

async function runAlerts(listing) {
  if (!listing || listing.status !== "active") return 0;
  const searches = await prisma.savedSearch.findMany({
    where: { alertsOn: true, userId: { not: listing.ownerId } },
    include: { user: { select: { id: true, email: true, fullName: true, isSuspended: true, studentVerifiedAt: true } } },
    take: 3000,
  });
  const cutoff = Date.now() - HOUR;
  const emailed = new Set();
  let sent = 0;
  for (const s of searches) {
    const u = s.user;
    if (!u?.email || u.isSuspended || emailed.has(u.id)) continue;
    if (s.lastAlertAt && s.lastAlertAt.getTime() > cutoff) continue;
    if (listing.studentsOnly && !u.studentVerifiedAt) continue;
    if (!matchesFilters(s.filters || {}, listing)) continue;
    emailed.add(u.id); // one email per person per listing, even with several matching searches
    await prisma.savedSearch.update({ where: { id: s.id }, data: { lastAlertAt: new Date() } });
    const link = `${SITE}/listings/${listing.id}`;
    await sendEmail({
      to: u.email,
      subject: `New on Rooma: ${listing.title}`,
      html: `<div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto;"><h2 style="color:#2563eb;">Rooma</h2><p>A new listing matches your saved search <strong>${esc(s.name)}</strong>.</p><h3 style="color:#0f1e3d;">${esc(listing.title)}</h3><p>${esc(listing.currency || "GHS")} ${esc(Number(listing.price).toLocaleString("en-GH"))}${listing.address ? " · " + esc(listing.address) : ""}</p><p><a href="${esc(link)}" style="background:#2563eb;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;">View listing</a></p><p style="color:#64748b;font-size:13px;">Turn alerts off any time under Saved Searches on Rooma.</p></div>`,
      text: `A new listing matches your saved search "${s.name}": ${listing.title}. ${link}`,
    }).catch(() => {});
    sent++;
  }
  return sent;
}

/** Call after a listing goes live. Never throws. */
function alertSavedSearches(listing) {
  setImmediate(() => { runAlerts(listing).catch((e) => console.error("search alerts failed:", e.message)); });
}

module.exports = { alertSavedSearches, runAlerts, matchesFilters };
