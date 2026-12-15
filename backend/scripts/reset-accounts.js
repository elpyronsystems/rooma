// Deletes every user account (and everything that belongs to them: listings,
// bookings, sessions, messages, saved searches) so you can start fresh and
// test sign up with a real email code.
//
// It KEEPS the sample tourism places (they belong to a locked sample account).
//
// Run from the backend folder with DATABASE_URL set (or in backend/.env):
//   node scripts/reset-accounts.js          shows what WOULD be deleted, deletes nothing
//   node scripts/reset-accounts.js --yes    really deletes. This cannot be undone.
//
// Take a backup first (scripts/backup-db.sh) if you are not sure.
require("dotenv").config();
const { PrismaClient } = require("@prisma/client");
const { SAMPLE_OWNER_EMAIL } = require("../src/utils/sample");

async function main() {
  const really = process.argv.includes("--yes");
  const prisma = new PrismaClient();
  try {
    const where = { NOT: { email: SAMPLE_OWNER_EMAIL } };
    const [users, listings, bookings] = await Promise.all([
      prisma.user.count({ where }),
      prisma.listing.count({ where: { owner: where } }),
      prisma.booking.count({ where: { user: where } }),
    ]);
    console.log(`Accounts to delete: ${users}`);
    console.log(`Their listings: ${listings}`);
    console.log(`Their bookings: ${bookings}`);
    console.log(`Kept: the sample tourism account (${SAMPLE_OWNER_EMAIL}) and its places.`);

    if (!really) {
      console.log("\nNothing was deleted. Run again with --yes to delete.");
      return;
    }
    const result = await prisma.user.deleteMany({ where });
    console.log(`\nDeleted ${result.count} accounts and everything that belonged to them.`);
    console.log("Next: create your admin account (see the steps in the chat), then test sign up.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
