const prisma = require("../config/prisma");
const { sendEmail } = require("../utils/email");
const { generateCode, hashCode, codesMatch } = require("../utils/otp");
const { OTP } = require("../config/security");
const { isSchoolEmail } = require("../utils/studentAccess");
const { recordAudit } = require("../utils/audit");

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** GET /api/students/status */
async function status(req, res, next) {
  try {
    const u = await prisma.user.findUnique({ where: { id: req.user.id }, select: { studentVerifiedAt: true, schoolEmail: true } });
    res.json({ verified: Boolean(u?.studentVerifiedAt), schoolEmail: u?.studentVerifiedAt ? u.schoolEmail : null });
  } catch (err) { next(err); }
}

/** POST /api/students/verify/start { schoolEmail } sends a code to the school address. */
async function start(req, res, next) {
  try {
    const schoolEmail = String(req.body.schoolEmail).trim().toLowerCase();
    if (!isSchoolEmail(schoolEmail)) {
      return res.status(400).json({ error: "Use your school email. It usually ends in .edu.gh or .ac.gh." });
    }
    const taken = await prisma.user.findFirst({ where: { schoolEmail, studentVerifiedAt: { not: null }, id: { not: req.user.id } }, select: { id: true } });
    if (taken) return res.status(409).json({ error: "That school email is already used by another account." });

    const recent = await prisma.studentVerification.findFirst({ where: { userId: req.user.id }, orderBy: { createdAt: "desc" } });
    if (recent && Date.now() - recent.createdAt.getTime() < OTP.resendCooldown) {
      return res.status(429).json({ error: "Please wait a minute before asking for another code." });
    }

    const code = generateCode();
    await prisma.studentVerification.updateMany({ where: { userId: req.user.id, verifiedAt: null }, data: { expiresAt: new Date() } });
    await prisma.studentVerification.create({
      data: { userId: req.user.id, schoolEmail, codeHash: hashCode(code), expiresAt: new Date(Date.now() + OTP.ttl) },
    });
    const sent = await sendEmail({
      to: schoolEmail,
      subject: "Confirm you are a student on Rooma",
      html: `<div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto;"><h2 style="color:#2563eb;">Rooma</h2><p>Your student verification code is:</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px;color:#0f1e3d;">${esc(code)}</p><p style="color:#64748b;font-size:14px;">It expires in 10 minutes. If you did not ask for it, ignore this email.</p></div>`,
      text: `Your Rooma student verification code is ${code}. It expires in 10 minutes.`,
    }).catch(() => ({ sent: false }));
    if (!sent?.sent && process.env.NODE_ENV !== "production") console.log(`[dev] student code for ${schoolEmail}: ${code}`);
    res.json({ message: "We sent a code to your school email." });
  } catch (err) { next(err); }
}

/** POST /api/students/verify/confirm { code } */
async function confirm(req, res, next) {
  try {
    const v = await prisma.studentVerification.findFirst({
      where: { userId: req.user.id, verifiedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" },
    });
    const bad = { error: "That code is invalid or has expired. Request a new one." };
    if (!v) return res.status(400).json(bad);
    const counted = await prisma.studentVerification.updateMany({ where: { id: v.id, attempts: { lt: OTP.maxAttempts } }, data: { attempts: { increment: 1 } } });
    if (counted.count !== 1) return res.status(400).json({ error: "Too many wrong attempts. Please request a new code." });
    if (!codesMatch(req.body.code, v.codeHash)) return res.status(400).json(bad);

    await prisma.$transaction([
      prisma.studentVerification.update({ where: { id: v.id }, data: { verifiedAt: new Date() } }),
      prisma.user.update({ where: { id: req.user.id }, data: { studentVerifiedAt: new Date(), schoolEmail: v.schoolEmail } }),
    ]);
    recordAudit({ actorId: req.user.id, action: "student.verified", entityType: "user", entityId: req.user.id, metadata: { ip: req.ip } });
    res.json({ verified: true });
  } catch (err) { next(err); }
}

module.exports = { status, start, confirm };
