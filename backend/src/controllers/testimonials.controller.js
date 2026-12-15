const prisma = require("../config/prisma");
const { recordAudit } = require("../utils/audit");

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const MIN_ACCOUNT_AGE_MS = 24 * 60 * 60 * 1000; // don't pop up on someone's first day

const ROLE_LABELS = {
  seeker: "Guest",
  landlord: "Landlord",
  agent: "Agent",
  hotel_manager: "Hotel manager",
  institution: "Institution",
  real_estate: "Real estate",
  admin: "Rooma team",
};

// "Ama Serwaa Mensah" -> "Ama M." — never expose a full name or any contact detail.
function publicName(fullName) {
  const parts = String(fullName || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Rooma user";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

/** GET /api/testimonials — approved testimonials only, newest first. */
async function listPublic(req, res, next) {
  try {
    const rows = await prisma.testimonial.findMany({
      where: { status: "approved" },
      orderBy: { createdAt: "desc" },
      take: 12,
      include: { user: { select: { fullName: true, role: true } } },
    });
    res.json(
      rows.map((t) => ({
        id: t.id,
        quote: t.quote,
        rating: t.rating,
        author: publicName(t.user.fullName),
        role: ROLE_LABELS[t.user.role] || "Guest",
      }))
    );
  } catch (err) {
    next(err);
  }
}

/** GET /api/testimonials/prompt — should the weekly pop-up show for this user? */
async function promptStatus(req, res, next) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { createdAt: true, testimonialSnoozedUntil: true, isSuspended: true, role: true },
    });
    if (!user || user.isSuspended || user.role === "admin") return res.json({ due: false });

    const now = Date.now();
    const oldEnough = now - new Date(user.createdAt).getTime() >= MIN_ACCOUNT_AGE_MS;
    const snoozed = user.testimonialSnoozedUntil && new Date(user.testimonialSnoozedUntil).getTime() > now;
    res.json({ due: Boolean(oldEnough && !snoozed) });
  } catch (err) {
    next(err);
  }
}

async function snoozeFor(userId) {
  await prisma.user.update({
    where: { id: userId },
    data: { testimonialSnoozedUntil: new Date(Date.now() + WEEK_MS) },
  });
}

/** POST /api/testimonials/snooze — "Maybe later": hide the pop-up for a week. */
async function snooze(req, res, next) {
  try {
    await snoozeFor(req.user.id);
    res.json({ message: "We'll ask again next week." });
  } catch (err) {
    next(err);
  }
}

/** POST /api/testimonials — submit one; it waits for admin approval. */
async function createTestimonial(req, res, next) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { testimonialSnoozedUntil: true, isSuspended: true },
    });
    if (!user || user.isSuspended) return res.status(403).json({ error: "Account not allowed to post." });

    // One testimonial a week per person, even if they bypass the pop-up.
    if (user.testimonialSnoozedUntil && new Date(user.testimonialSnoozedUntil).getTime() > Date.now()) {
      return res.status(429).json({ error: "You can share another testimonial next week." });
    }

    const { quote, rating } = req.body;
    const created = await prisma.testimonial.create({
      data: { userId: req.user.id, quote, rating },
    });
    await snoozeFor(req.user.id);

    res.status(201).json({ id: created.id, message: "Thank you! Your testimonial will appear once our team has reviewed it." });
  } catch (err) {
    next(err);
  }
}

/** GET /api/admin/testimonials?status=pending|approved|rejected */
async function adminList(req, res, next) {
  try {
    const status = ["pending", "approved", "rejected"].includes(req.query.status) ? req.query.status : undefined;
    const rows = await prisma.testimonial.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { user: { select: { fullName: true, role: true, email: true } } },
    });
    res.json(rows);
  } catch (err) {
    next(err);
  }
}

/** PATCH /api/admin/testimonials/:id  { status } */
async function adminReview(req, res, next) {
  try {
    const { id } = req.params;
    const existing = await prisma.testimonial.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: "Testimonial not found" });

    const updated = await prisma.testimonial.update({
      where: { id },
      data: { status: req.body.status, reviewedBy: req.user.id, reviewedAt: new Date() },
    });
    await recordAudit({
      actorId: req.user.id,
      action: `testimonial.${req.body.status}`,
      entityType: "testimonial",
      entityId: id,
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

module.exports = { listPublic, promptStatus, snooze, createTestimonial, adminList, adminReview, publicName };
