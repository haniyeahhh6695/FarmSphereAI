/**
 * Image upload middleware using multer.
 * Used for crop disease detection image uploads.
 *
 * Constraints:
 *   - JPEG, PNG, WebP only
 *   - Max 10 MB per file
 *   - Stored in memory (buffer), then uploaded to Supabase Storage
 */

const multer = require("multer");

const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const storage = multer.memoryStorage();

const fileFilter = (_req, file, callback) => {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    callback(null, true);
  } else {
    callback(
      new Error("Invalid file type. Only JPEG, PNG, and WebP images are allowed."),
      false
    );
  }
};

const upload = multer({
  storage,
  limits: { fileSize: MAX_SIZE_BYTES },
  fileFilter,
});

module.exports = { upload };
