const prisma = require("../config/prisma");
const { canAccessListing } = require("../utils/studentAccess");
const { publicName } = require("../utils/publicName");
const { newMessageEvent } = require("../utils/notify");

const shape = (c, meId) => ({
  id: c.id,
  listing: c.listing && { id: c.listing.id, title: c.listing.title },
  other: publicName(c.seekerId === meId ? c.owner?.fullName : c.seeker?.fullName),
  lastMessageAt: c.lastMessageAt,
  lastMessage: c.messages?.[0]?.body?.slice(0, 120) ?? "",
  unread: c._unread ?? 0,
});

async function mine(req, convId) {
  const c = await prisma.conversation.findUnique({ where: { id: convId }, include: { listing: { select: { id: true, title: true } } } });
  if (!c || (c.seekerId !== req.user.id && c.ownerId !== req.user.id)) return null;
  return c;
}

/** POST /api/listings/:listingId/conversations  { body }: a seeker messages the provider. */
async function startConversation(req, res, next) {
  try {
    const listing = await prisma.listing.findUnique({ where: { id: req.params.listingId }, select: { id: true, ownerId: true, status: true, title: true, studentsOnly: true } });
    if (!listing || listing.status !== "active" || !(await canAccessListing(listing, req.user))) return res.status(404).json({ error: "Listing not found" });
    if (listing.ownerId === req.user.id) return res.status(403).json({ error: "You can't message yourself." });
    const conv = await prisma.conversation.upsert({
      where: { listingId_seekerId: { listingId: listing.id, seekerId: req.user.id } },
      update: { lastMessageAt: new Date() },
      create: { listingId: listing.id, seekerId: req.user.id, ownerId: listing.ownerId },
    });
    await prisma.message.create({ data: { conversationId: conv.id, senderId: req.user.id, body: req.body.body } });
    const me = await prisma.user.findUnique({ where: { id: req.user.id }, select: { fullName: true } });
    newMessageEvent(listing.ownerId, publicName(me?.fullName), listing.title);
    res.status(201).json({ id: conv.id });
  } catch (err) { next(err); }
}

/** GET /api/conversations */
async function listConversations(req, res, next) {
  try {
    const rows = await prisma.conversation.findMany({
      where: { OR: [{ seekerId: req.user.id }, { ownerId: req.user.id }] },
      orderBy: { lastMessageAt: "desc" }, take: 100,
      include: {
        listing: { select: { id: true, title: true } },
        seeker: { select: { fullName: true } }, owner: { select: { fullName: true } },
        messages: { orderBy: { createdAt: "desc" }, take: 1, select: { body: true } },
        _count: { select: { messages: { where: { readAt: null, senderId: { not: req.user.id } } } } },
      },
    });
    res.json(rows.map((c) => shape({ ...c, _unread: c._count?.messages ?? 0 }, req.user.id)));
  } catch (err) { next(err); }
}

/** GET /api/conversations/:conversationId/messages  (marks theirs as read) */
async function getMessages(req, res, next) {
  try {
    const c = await mine(req, req.params.conversationId);
    if (!c) return res.status(404).json({ error: "Conversation not found" });
    await prisma.message.updateMany({ where: { conversationId: c.id, senderId: { not: req.user.id }, readAt: null }, data: { readAt: new Date() } });
    const msgs = await prisma.message.findMany({ where: { conversationId: c.id }, orderBy: { createdAt: "asc" }, take: 300 });
    res.json({
      listing: c.listing,
      messages: msgs.map((m) => ({ id: m.id, body: m.body, createdAt: m.createdAt, mine: m.senderId === req.user.id })),
    });
  } catch (err) { next(err); }
}

/** POST /api/conversations/:conversationId/messages */
async function sendMessage(req, res, next) {
  try {
    const c = await mine(req, req.params.conversationId);
    if (!c) return res.status(404).json({ error: "Conversation not found" });
    const msg = await prisma.message.create({ data: { conversationId: c.id, senderId: req.user.id, body: req.body.body } });
    await prisma.conversation.update({ where: { id: c.id }, data: { lastMessageAt: new Date() } });
    res.status(201).json({ id: msg.id, body: msg.body, createdAt: msg.createdAt, mine: true });
  } catch (err) { next(err); }
}

module.exports = { startConversation, listConversations, getMessages, sendMessage };
