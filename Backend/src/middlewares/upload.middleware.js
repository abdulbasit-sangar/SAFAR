// ─────────────────────────────────────────────────────────────────────────────
// Upload middleware using ImageKit and in-memory buffers.
//
// WHAT CHANGED vs the old Cloudinary version:
//   OLD: multer.diskStorage → save to disk → upload to Cloudinary → delete from disk
//   NEW: multer.memoryStorage → file lives in RAM as buffer → upload to ImageKit → done
//
// Why memoryStorage:
//   - No disk I/O, no temp files to clean up
//   - Works on serverless / platforms with read-only filesystems (Render, Railway)
//   - Faster   one less file system round-trip
//
// ImageKit response fields used:
//   result.url        → full image URL  (stored in DB as `url`)
//   result.fileId     → ImageKit file ID (stored in DB as `public_id`, used for deletion)
// ─────────────────────────────────────────────────────────────────────────────

import multer from "multer";
import imagekit from "../config/imagekit.js";
import { ApiError } from "../utils/apiHelpers.js";
import { MAX_CAR_IMAGES } from "../constants/car.constants.js";

// ─── Constants ────────────────────────────────────────────────────────────────
const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
];
const MAX_FILE_SIZE_MB = 5;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
const MAX_FILES = MAX_CAR_IMAGES; // single source: car.constants.js
const IMAGEKIT_OPERATION_TIMEOUT_MS = 30_000;
const UPLOAD_CONCURRENCY = 5; // parallel ImageKit uploads per request

// ─── Explicit multipart limits ──────────────────────────────────────────────
// SECURITY HARDENING (2026-11-03 audit): multer leaves fields/parts/fieldSize
// unbounded by default. fileSize + files alone cap the *files*, but an
// attacker could smuggle gigabytes through *fields* (each up to 1 MB,
// unlimited count) with a single file attached. These bounds make the worst
// case explicit: 20 × 5 MB files + 30 × 16 KB fields ≈ 100.5 MB per request.
// The create-listing form sends 23 text fields (car.validator.js)   30 leaves
// margin. parts = files + fields, +5 margin.
const MAX_FIELDS = 30;
const MAX_PARTS = MAX_FILES + MAX_FIELDS + 5; // 55
const MAX_FIELD_SIZE_BYTES = 16 * 1024; // largest legit field: description (2000 chars)
// Total HTTP request-size guard (see rejectOversizedRequests below):
// 100 MB of images + text fields + multipart framing overhead.
export const MAX_REQUEST_BYTES = 106 * 1024 * 1024;

const withTimeout = (promise, message) =>
  Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(
        () => reject(new Error(message)),
        IMAGEKIT_OPERATION_TIMEOUT_MS,
      ),
    ),
  ]);

// ─── Memory storage ───────────────────────────────────────────────────────────
// Files go into req.files[i].buffer   no disk writes at all.
const storage = multer.memoryStorage();

// ─── File type filter ─────────────────────────────────────────────────────────
const fileFilter = (req, file, cb) => {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new ApiError(
        400,
        `Invalid file type: ${file.mimetype}. Only JPEG, PNG and WEBP are allowed.`,
      ),
      false,
    );
  }
};

// ─── Multer instance ──────────────────────────────────────────────────────────
const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES, // 5 MB per file   UNCHANGED
    files: MAX_FILES, // max MAX_CAR_IMAGES files per request   UNCHANGED
    fields: MAX_FIELDS, // max text fields per request (hardening)
    parts: MAX_PARTS, // max total parts = files + fields (hardening)
    fieldSize: MAX_FIELD_SIZE_BYTES, // max bytes per text field (hardening)
    fieldNameSize: 100, // multer default, now explicit
    headerPairs: 2000, // multer default, now explicit
  },
});

// ─── Core upload function ─────────────────────────────────────────────────────
/**
 * uploadToImageKit(file)
 *
 * Uploads a single multer file (from memoryStorage) to ImageKit.
 * Returns an object shaped to match the existing Car schema:
 *   { url: string, public_id: string }
 *
 * @param {Express.Multer.File} file - multer file object (must have .buffer)
 * @returns {Promise<{ url: string, public_id: string }>}
 */
export const uploadToImageKit = async (file) => {
  // Build a clean filename: strip spaces and special chars
  const safeName = `car_${Date.now()}_${Math.round(Math.random() * 1e6)}`;
  const ext = file.mimetype.split("/")[1]; // jpeg | png | webp
  const fileName = `${safeName}.${ext}`;

  const uploadPromise = imagekit.upload({
    file: file.buffer, // Buffer from memoryStorage
    fileName,
    folder: "/cars", // Organises uploads under /cars in ImageKit dashboard
    useUniqueFileName: false, // We already generate a unique name above
    tags: ["car", "marketplace"],
  });

  // Promise.race does not cancel the underlying HTTP call   if the timeout
  // wins the race, the real ImageKit upload keeps running in the background
  // and can still land afterwards. Left unhandled, that produces exactly
  // the reported symptom ("images sometimes end up in ImageKit even though
  // the request reported failure"): a file appears in the dashboard that
  // nothing in Mongo ever references, because it was never part of
  // `uploaded` and so never went through the normal rollback path. `timedOut`
  // distinguishes this from the ordinary fast path, so a late-arriving
  // success is deleted automatically ONLY when we already gave up on it
  // a normal successful upload must never be touched here.
  let timedOut = false;
  let result;
  try {
    result = await Promise.race([
      uploadPromise,
      new Promise((_, reject) =>
        setTimeout(() => {
          timedOut = true;
          reject(new Error("ImageKit upload timed out"));
        }, IMAGEKIT_OPERATION_TIMEOUT_MS),
      ),
    ]);
  } catch (error) {
    if (timedOut) {
      uploadPromise
        .then((lateResult) => {
          if (lateResult?.fileId) {
            imagekit
              .deleteFile(lateResult.fileId)
              .catch((cleanupErr) =>
                console.error(
                  `[uploadToImageKit] failed to clean up late-arriving upload ${lateResult.fileId} after timeout:`,
                  cleanupErr.message,
                ),
              );
          }
        })
        .catch(() => {
          /* Original upload failing too is not a new problem to handle here. */
        });
    }
    throw error;
  }

  if (!result?.url || !result?.fileId) {
    throw new ApiError(502, "ImageKit returned an incomplete upload result");
  }

  return {
    url: result.url, // full HTTPS URL
    public_id: result.fileId, // ImageKit file ID   used for deletion
  };
};

/**
 * uploadManyToImageKit(files)
 *
 * Uploads files in small parallel batches. Called from the car controller after
 * multer has populated req.files.
 *
 * @param {Express.Multer.File[]} files
 * @returns {Promise<Array<{ url: string, public_id: string }>>}
 */
export const uploadManyToImageKit = async (files = []) => {
  // Bounded concurrency: with up to MAX_CAR_IMAGES files, firing every upload
  // at once risks ImageKit rate limits and per-upload timeouts. Batches keep
  // the same all-or-nothing contract: after the first failed batch no further
  // uploads start, and everything that did land is rolled back below.
  const settled = [];
  for (let i = 0; i < files.length; i += UPLOAD_CONCURRENCY) {
    const batch = files.slice(i, i + UPLOAD_CONCURRENCY);
    const results = await Promise.allSettled(
      batch.map((file) => uploadToImageKit(file)),
    );
    settled.push(...results);
    if (results.some((result) => result.status === "rejected")) break;
  }

  const uploaded = settled
    .filter((result) => result.status === "fulfilled")
    .map((result) => result.value);
  const failed = settled.find((result) => result.status === "rejected");

  if (failed) {
    const cleanup = await deleteManyFromImageKit(uploaded);
    failed.reason.cleanup = cleanup;
    throw failed.reason;
  }

  return uploaded;
};

/**
 * deleteFromImageKit(fileId)
 *
 * Deletes a single file from ImageKit by its fileId (stored as public_id).
 * Called when a car is deleted or an image is removed during edit.
 * User-initiated cleanup can set throwOnError so the database is not changed
 * when ImageKit did not confirm deletion.
 *
 * @param {string} fileId - the ImageKit fileId (stored in DB as public_id)
 */
export const deleteFromImageKit = async (
  fileId,
  { throwOnError = false } = {},
) => {
  try {
    await withTimeout(
      imagekit.deleteFile(fileId),
      `ImageKit delete timed out for fileId: ${fileId}`,
    );
    return { public_id: fileId, ok: true, missing: false };
  } catch (err) {
    const message = String(err?.message || "");
    const status = err?.statusCode || err?.status || err?.response?.status;
    if (status === 404 || /not found|does not exist/i.test(message)) {
      return { public_id: fileId, ok: true, missing: true };
    }
    console.warn(`ImageKit delete failed for fileId: ${fileId}`, err.message);
    if (throwOnError) throw err;
    // 4xx (other than 404, handled above) means the request itself is
    // invalid   retrying will never succeed. 5xx, timeouts and network
    // errors are temporary and worth retrying with backoff.
    const permanent = status === 400 || status === 401 || status === 403;
    return {
      public_id: fileId,
      ok: false,
      missing: false,
      error: message,
      permanent,
    };
  }
};

/**
 * deleteManyFromImageKit(images)
 *
 * Deletes a list of images from ImageKit.
 * Uses allSettled so all files get an attempted deletion. With throwOnError,
 * the caller receives a failure after every deletion attempt completes.
 *
 * @param {Array<{ url: string, public_id: string }>} images
 */
export const deleteManyFromImageKit = async (
  images = [],
  { throwOnError = false } = {},
) => {
  const results = await Promise.all(
    images.map(({ public_id }) =>
      deleteFromImageKit(public_id, { throwOnError }),
    ),
  );
  return {
    deleted: results.filter((result) => result.ok),
    failed: results.filter((result) => !result.ok),
  };
};

// ─── Multer middleware exports ─────────────────────────────────────────────────
export const uploadSingle = upload.single("image");
export const uploadMultiple = upload.array("images", MAX_FILES);

// ─── Total request-size guard ───────────────────────────────────────────────
/**
 * rejectOversizedRequests
 *
 * Rejects requests whose Content-Length exceeds MAX_REQUEST_BYTES with 413
 * BEFORE multer parses anything into memory. Must be registered BEFORE
 * uploadMultiple in the route chain:
 *   router.post("/", verifyJWT, uploadLimiter, rejectOversizedRequests,
 *     uploadMultiple, handleUploadErrors, ...)
 *
 * Requests without Content-Length (chunked encoding) pass through   the
 * explicit multer limits above are the backstop for those.
 */
export const rejectOversizedRequests = (req, res, next) => {
  const raw = req.headers?.["content-length"];
  if (raw == null) return next();
  const length = Number(raw);
  if (!Number.isFinite(length) || length < 0) return next();
  if (length > MAX_REQUEST_BYTES) {
    return next(
      new ApiError(
        413,
        "Request too large. Maximum upload request size is 106 MB.",
      ),
    );
  }
  next();
};

// ─── Multer error handler ──────────────────────────────────────────────────────
/**
 * handleUploadErrors
 *
 * Must be registered AFTER the multer middleware in the route chain:
 *   router.post("/", verifyJWT, uploadMultiple, handleUploadErrors, controller)
 *
 * Converts multer-specific errors (file size, file count, unexpected field)
 * into clean ApiError JSON responses.
 */
export const handleUploadErrors = (err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return next(
        new ApiError(
          400,
          `File too large. Maximum size is ${MAX_FILE_SIZE_MB}MB per image.`,
        ),
      );
    }
    if (err.code === "LIMIT_FILE_COUNT") {
      return next(
        new ApiError(
          400,
          `Too many files. Maximum is ${MAX_FILES} images per car.`,
        ),
      );
    }
    if (err.code === "LIMIT_UNEXPECTED_FILE") {
      return next(
        new ApiError(
          400,
          `Unexpected field: ${err.field}. Use "images" as the field name.`,
        ),
      );
    }
    return next(new ApiError(400, err.message));
  }
  // Busboy-level parse failures (e.g. a truncated multipart body) arrive as
  // plain Errors, not MulterErrors. A client-malformed request is a 400, not
  // a 500   and the raw parser message stays out of the response.
  if (err && /unexpected end of form/i.test(err.message || "")) {
    return next(
      new ApiError(
        400,
        "Malformed upload request: the multipart body is incomplete.",
      ),
    );
  }
  next(err);
};
