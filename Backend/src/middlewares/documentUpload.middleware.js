import multer from "multer";
import { ApiError } from "../utils/apiHelpers.js";

// Private verification-document upload: memory storage only, the bytes
// go straight into SellerDocument (MongoDB)   never to ImageKit/public
// URLs. PDF + common image scans, 5 MB each, max 3 files.
export const MAX_SELLER_DOCUMENTS = 3;
export const MAX_SELLER_DOCUMENT_BYTES = 5 * 1024 * 1024;

const ALLOWED = {
  "application/pdf": [[0x25, 0x50, 0x44, 0x46]], // %PDF
  "image/jpeg": [[0xff, 0xd8, 0xff]],
  "image/png": [[0x89, 0x50, 0x4e, 0x47]],
  "image/webp": null, // RIFF....WEBP checked below
};

const magicMatches = (file) => {
  const buf = file.buffer;
  if (!buf || buf.length < 12) return false;
  if (file.mimetype === "image/webp") {
    return (
      buf.toString("ascii", 0, 4) === "RIFF" &&
      buf.toString("ascii", 8, 12) === "WEBP"
    );
  }
  const signatures = ALLOWED[file.mimetype];
  if (!signatures) return false;
  return signatures.some((sig) => sig.every((byte, i) => buf[i] === byte));
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_SELLER_DOCUMENT_BYTES,
    files: MAX_SELLER_DOCUMENTS,
    fields: 20,
    fieldSize: 16 * 1024,
  },
  fileFilter: (req, file, cb) => {
    if (!Object.prototype.hasOwnProperty.call(ALLOWED, file.mimetype)) {
      return cb(
        new ApiError(
          400,
          "Invalid document type. Only PDF, JPEG, PNG and WEBP documents are allowed.",
        ),
      );
    }
    cb(null, true);
  },
});

export const uploadSellerDocuments = (req, res, next) => {
  upload.array("documents", MAX_SELLER_DOCUMENTS)(req, res, (err) => {
    if (err) {
      if (err instanceof ApiError) return next(err);
      if (err.code === "LIMIT_FILE_SIZE") {
        return next(
          new ApiError(
            400,
            "Document too large. Maximum size is 5MB per document.",
          ),
        );
      }
      if (
        err.code === "LIMIT_FILE_COUNT" ||
        err.code === "LIMIT_UNEXPECTED_FILE"
      ) {
        return next(
          new ApiError(400, "Too many documents. Maximum is 3 documents."),
        );
      }
      return next(
        new ApiError(
          400,
          "The document upload was not in the expected format.",
        ),
      );
    }
    for (const file of req.files || []) {
      if (!magicMatches(file)) {
        return next(
          new ApiError(
            400,
            "Invalid document type. Only PDF, JPEG, PNG and WEBP documents are allowed.",
          ),
        );
      }
    }
    next();
  });
};
