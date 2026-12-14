const express = require("express");
const { uuidParams } = require("../middleware/uuidParams");
const { uploadDocuments, getListingDocuments, deleteDocument } = require("../controllers/documents.controller");
const { requireAuth } = require("../middleware/auth");
const uploadDocument = require("../middleware/uploadDocument");
const { uploadLimiter } = require("../middleware/rateLimit");

// mergeParams lets this router read :listingId from the parent mount path
const router = express.Router({ mergeParams: true });
uuidParams(router);

router.get("/", requireAuth, getListingDocuments);
router.post("/", uploadLimiter, requireAuth, uploadDocument.array("files", 10), uploadDocuments);
router.delete("/:documentId", requireAuth, deleteDocument);

module.exports = router;
