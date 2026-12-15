// Promotes an existing, verified account to admin. Run from the backend
// folder with DATABASE_URL set (or in backend/.env):
//   npm run make-admin -- 0244000000
//   npm run make-admin -- someone@example.com
// Use this for the very first admin. After that, admins invite the rest of the
// team from the Users page (Invite a team member).
// This replaces the old shared admin access code that was visible in the
// website's code.
require("dotenv").config();
const { PrismaClient } = require("@prisma/client");

async function main() {
  const who = (process.argv[2] || "").trim();
  const isPhone = /^0\d{9}$/.test(who);
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(who);
  if (!isPhone && !isEmail) {
    console.error("Usage: npm run make-admin -- <10-digit phone number or email>");
    process.exit(1);
  }
  const prisma = new PrismaClient();
  try {
    const user = isPhone
      ? await prisma.user.findUnique({ where: { phoneNumber: who } })
      : await prisma.user.findFirst({ where: { email: { equals: who, mode: "insensitive" } } });
    if (!user) throw new Error(`No account found for ${who}`);
    if (!user.phoneVerified && !user.emailVerifiedAt) {
      throw new Error("That account hasn't verified its email or phone yet. Finish signup first.");
    }
    await prisma.user.update({ where: { id: user.id }, data: { role: "admin" } });
    // End old sessions so the next login gets the stricter admin timeouts.
    await prisma.session.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date(), revokeReason: "role_changed" },
    });
    await prisma.auditLog.create({
      data: { actorId: user.id, action: "user.promoted_admin_cli", entityType: "user", entityId: user.id },
    });
    console.log(`${user.fullName} (${who}) is now an admin. They need to log in again.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
