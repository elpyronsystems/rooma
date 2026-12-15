const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID_PARAMS = ["id", "listingId", "mediaId", "documentId", "bookingId", "blockId", "conversationId"];

/**
 * Rejects ids that aren't UUIDs before they reach the database, so garbage
 * ids return a clean 404 instead of a database error.
 */
function uuidParams(router) {
  router.param(ID_PARAMS, (req, res, next, value) => {
    if (!UUID.test(String(value))) {
      return res.status(404).json({ error: "Not found" });
    }
    next();
  });
}

module.exports = { uuidParams, UUID };
