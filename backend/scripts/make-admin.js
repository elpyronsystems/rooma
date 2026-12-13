// Promotes an existing, verified account to admin. Run from the backend
// folder with DATABASE_URL set (or in backend/.env):
//   npm run make-admin -- 0244000000
// This replaces the old shared admin access code that was visible in the
// website's code.
require("dotenv").config();
const { PrismaClient } = require("@prisma/client");

async function main() {
  const phone = process.argv[2];
  if (!/^0\d{9}$/.test(phone || "")) {
    console.error("Usage: npm run make-admin -- <10-digit phone number>");
    process.exit(1);
  }
  const prisma = new PrismaClient();
  try {
    const user = await prisma.user.findUnique({ where: { phoneNumber: phone } });
    if (!user) throw new Error(`No account with phone number ${phone}`);
    if (!user.phoneVerified) throw new Error("That account hasn't verified its phone number yet");
    await prisma.user.update({ where: { id: user.id }, data: { role: "admin" } });
    // End old sessions so the next login gets the stricter admin timeouts.
    await prisma.session.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date(), revokeReason: "role_changed" },
    });
    await prisma.auditLog.create({
      data: { actorId: user.id, action: "user.promoted_admin_cli", entityType: "user", entityId: user.id },
    });
    console.log(`${user.fullName} (${phone}) is now an admin. They need to log in again.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
