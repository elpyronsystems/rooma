const prisma = require("../config/prisma");

const MAX_SEARCHES = 10;
const pick = (s) => ({ id: s.id, name: s.name, filters: s.filters, alertsOn: s.alertsOn, createdAt: s.createdAt });

async function list(req, res, next) {
  try {
    const rows = await prisma.savedSearch.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: "desc" }, take: MAX_SEARCHES });
    res.json(rows.map(pick));
  } catch (err) { next(err); }
}

async function create(req, res, next) {
  try {
    const count = await prisma.savedSearch.count({ where: { userId: req.user.id } });
    if (count >= MAX_SEARCHES) return res.status(400).json({ error: `You can keep up to ${MAX_SEARCHES} saved searches. Delete one first.` });
    const { name, filters, alertsOn } = req.body;
    const row = await prisma.savedSearch.create({ data: { userId: req.user.id, name, filters, alertsOn: alertsOn ?? true } });
    res.status(201).json(pick(row));
  } catch (err) { next(err); }
}

async function update(req, res, next) {
  try {
    const out = await prisma.savedSearch.updateMany({ where: { id: req.params.id, userId: req.user.id }, data: { alertsOn: req.body.alertsOn } });
    if (out.count !== 1) return res.status(404).json({ error: "Saved search not found" });
    res.json({ id: req.params.id, alertsOn: req.body.alertsOn });
  } catch (err) { next(err); }
}

async function remove(req, res, next) {
  try {
    const out = await prisma.savedSearch.deleteMany({ where: { id: req.params.id, userId: req.user.id } });
    if (out.count !== 1) return res.status(404).json({ error: "Saved search not found" });
    res.status(204).end();
  } catch (err) { next(err); }
}

module.exports = { list, create, update, remove };
