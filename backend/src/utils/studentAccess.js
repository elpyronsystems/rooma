const prisma = require("../config/prisma");

/** School email rule: Ghanaian university and college domains, plus any extras the team lists. */
function isSchoolEmail(email) {
  const e = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return false;
  const domain = e.split("@")[1];
  if (/(^|\.)edu\.gh$/.test(domain) || /(^|\.)ac\.gh$/.test(domain)) return true;
  const extra = String(process.env.STUDENT_EMAIL_DOMAINS || "").split(",").map((d) => d.trim().toLowerCase()).filter(Boolean);
  return extra.some((d) => domain === d || domain.endsWith("." + d));
}

/** True when this signed-in user may see student-only listings. */
async function canSeeStudentOnly(user) {
  if (!user) return false;
  if (user.role === "admin") return true;
  const row = await prisma.user.findUnique({ where: { id: user.id }, select: { studentVerifiedAt: true } });
  return Boolean(row && row.studentVerifiedAt);
}

/** Prisma where-fragment that hides student-only listings from everyone else (owners still see their own). */
async function studentOnlyFilter(user) {
  if (await canSeeStudentOnly(user)) return {};
  return { OR: [{ studentsOnly: false }, ...(user ? [{ ownerId: user.id }] : [])] };
}

/** For a single listing: can this viewer interact with it? */
async function canAccessListing(listing, user) {
  if (!listing || !listing.studentsOnly) return true;
  if (user && user.id === listing.ownerId) return true;
  return canSeeStudentOnly(user);
}

module.exports = { isSchoolEmail, canSeeStudentOnly, studentOnlyFilter, canAccessListing };
