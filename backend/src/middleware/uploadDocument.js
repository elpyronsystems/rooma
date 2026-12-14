const multer = require("multer");
const { ALLOWED_DOCUMENT_TYPES, MAX_FILE_SIZE_BYTES } = require("../utils/mediaTypes");

const storage = multer.memoryStorage();

// Same "declared type is just a first filter" logic as photo uploads —
// the real check on actual file bytes happens in documents.controller.js.
function fileFilter(req, file, cb) {
  if (!ALLOWED_DOCUMENT_TYPES.includes(file.mimetype)) {
    const err = new Error("Unsupported file type. Only JPEG, PNG, WEBP images and PDF documents are allowed.");
    err.status = 400;
    return cb(err);
  }
  cb(null, true);
}

const uploadDocument = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 10, fields: 5, parts: 20, fieldSize: 1024 },
});

module.exports = uploadDocument;
