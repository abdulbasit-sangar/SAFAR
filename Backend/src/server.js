import "dotenv/config";
import app from "./app.js";
import connectDB from "./config/db.js";
import { initRedis, closeRedis } from "./config/redis.js";
import Admin from "./models/admin.model.js";
import Car from "./models/car.model.js";
import {
  processPendingImageCleanup,
  reconcileUnreferencedImageKitFiles,
  releaseWorkerLeases,
} from "./services/imageCleanup.service.js";
import ListingCreation from "./models/listingCreation.model.js";
import ImageCleanupTask from "./models/imageCleanupTask.model.js";
import AuctionVehicle from "./models/auctionVehicle.model.js";
import AuctionRequest from "./models/auctionRequest.model.js";
import AuctionQuotation from "./models/auctionQuotation.model.js";
import AuctionBidRecord from "./models/auctionBidRecord.model.js";
import AuctionShipment from "./models/auctionShipment.model.js";
import Notification from "./models/notification.model.js";
import ActivityLog from "./models/activityLog.model.js";
import SellerDocument from "./models/sellerDocument.model.js";
import { googleConfigStatus } from "./services/googleAuth.service.js";

const PORT = process.env.PORT || 5000;

// SECURITY FIX: Environment validation now applies in every environment,
// not only production. Previously a production deployment without
// NODE_ENV=production silently skipped secret-length, secret-difference
// and HTTPS checks.
const validateEnvironment = () => {
  const nodeEnv = process.env.NODE_ENV;
  if (!["production", "development", "test"].includes(nodeEnv)) {
    throw new Error(
      "NODE_ENV must be explicitly set to production, development, or test",
    );
  }

  if (
    nodeEnv !== "production" &&
    (process.env.FRONTEND_URL || "").startsWith("https://")
  ) {
    console.warn(
      'WARNING: FRONTEND_URL is HTTPS but NODE_ENV is not "production". ' +
        "This looks like a live deployment running in development mode: " +
        "set NODE_ENV=production on the hosting provider (Render) and redeploy.",
    );
  }

  const required = [
    "MONGODB_URI",
    "ACCESS_TOKEN_SECRET",
    "REFRESH_TOKEN_SECRET",
    "IMAGEKIT_PUBLIC_KEY",
    "IMAGEKIT_PRIVATE_KEY",
    "IMAGEKIT_URL_ENDPOINT",
    "FRONTEND_URL",
  ];
  const missing = required.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(", ")}`,
    );
  }

  // Google sign-in is optional at boot: without valid credentials the
  // button stays visible but reports not-configured, and email/password
  // keeps working. Warn in EVERY mode (a live deployment left in
  // development mode must not fail silently), naming variables only.
  const googleStatus = googleConfigStatus();
  if (!googleStatus.enabled) {
    const problems = [
      ...googleStatus.missing.map((name) => `${name} missing`),
      ...googleStatus.invalid.map((name) => `${name} invalid`),
    ];
    console.warn(
      `WARNING: Google sign-in disabled   ${problems.join(", ")}. ` +
        "Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REDIRECT_URI " +
        "on the backend service to enable it.",
    );
  }

  // Secrets: always checked, not only in production.
  if (process.env.ACCESS_TOKEN_SECRET === process.env.REFRESH_TOKEN_SECRET) {
    throw new Error("ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET must differ");
  }
  if (
    process.env.ACCESS_TOKEN_SECRET.length < 32 ||
    process.env.REFRESH_TOKEN_SECRET.length < 32
  ) {
    throw new Error("JWT secrets must be at least 32 characters");
  }

  if (nodeEnv === "production") {
    if (process.env.FRONTEND_URL.startsWith("http://")) {
      throw new Error("FRONTEND_URL must use HTTPS in production");
    }
    // OTP_HASH_SECRET is required in production so OTP/reset hashes are
    // HMACs, not unsalted SHA-256. In development it falls back to SHA-256.
    if (
      !process.env.OTP_HASH_SECRET ||
      process.env.OTP_HASH_SECRET.length < 32
    ) {
      throw new Error(
        "OTP_HASH_SECRET must be at least 32 characters in production",
      );
    }
    // SMTP is required in production   without it, password-reset and
    // manager-verification codes "send" but never arrive. In development
    // the transporter stays lazy so local work doesn't need mail credentials.
    const missingSmtp = [
      "SMTP_HOST",
      "SMTP_PORT",
      "SMTP_USER",
      "SMTP_PASS",
    ].filter((name) => !process.env[name]);
    if (missingSmtp.length > 0) {
      throw new Error(
        `Missing required SMTP environment variables in production: ${missingSmtp.join(", ")}`,
      );
    }
    // Warn (don't crash) if TRUST_PROXY isn't set in production: behind a
    // proxy like Render/Railway, every visitor appears as one IP and shares
    // a single rate-limit bucket, so everyone gets 429s.
    const trustProxyHops = Number(process.env.TRUST_PROXY || 0);
    if (!Number.isFinite(trustProxyHops) || trustProxyHops < 1) {
      console.warn(
        "WARNING: TRUST_PROXY is not >= 1 in production. " +
          "Set TRUST_PROXY=1 on your hosting provider (Render/Railway) " +
          "or all visitors will share one rate-limit bucket.",
      );
    }
    // Warn (don't crash) if REDIS_URL isn't set in production: rate
    // limits fall back to per-instance memory stores, so multiple
    // backend instances enforce limits independently and restarts reset
    // counters. Set REDIS_URL (Redis) for multi-instance deployments.
    if (!process.env.REDIS_URL?.trim()) {
      console.warn(
        "WARNING: REDIS_URL is not set   rate limits use per-instance " +
          "memory stores. Set REDIS_URL (Redis) so all backend instances " +
          "share counters and they survive restarts.",
      );
    }
  }

  if (process.env.ADMIN_SETUP_TOKEN === "change-me") {
    throw new Error(
      "ADMIN_SETUP_TOKEN must be changed from its placeholder value",
    );
  }
  if (
    process.env.ADMIN_SETUP_TOKEN &&
    process.env.ADMIN_SETUP_TOKEN.length < 32
  ) {
    throw new Error("ADMIN_SETUP_TOKEN must be at least 32 characters");
  }
};

// Manager/Sub-Admin RBAC   legacy "admin" role migration, unchanged.
const migrateLegacyAdminRole = async () => {
  const result = await Admin.updateMany(
    { role: "admin" },
    { $set: { role: "superadmin" } },
  );
  if (result.modifiedCount > 0) {
    console.log(
      `Migrated ${result.modifiedCount} legacy admin(s) to "superadmin"`,
    );
  }
};

const startServer = async () => {
  try {
    validateEnvironment();
    await connectDB();
    // Best-effort and non-blocking: a down Redis never prevents boot.
    // Per-request Redis failures follow the configured rate-limit
    // failure policy (see rateLimitStore.js).
    await initRedis();
    await migrateLegacyAdminRole();
    await ListingCreation.createIndexes();
    await ImageCleanupTask.createIndexes();
    await Car.createIndexes();
    // USA Auction Cars: creates the Auction* indexes (no migration   new
    // collections, auto-created on first boot like the others above).
    await AuctionVehicle.createIndexes();
    await AuctionRequest.createIndexes();
    await AuctionQuotation.createIndexes();
    await AuctionBidRecord.createIndexes();
    await AuctionShipment.createIndexes();
    // Builds the Admin indexes, including the partial unique index that
    // makes initial Super Admin setup atomic (initial_superadmin_singleton).
    // Instant on small collections; required once per deployment.
    await Admin.createIndexes();
    await Notification.createIndexes();
    await ActivityLog.createIndexes();
    await SellerDocument.createIndexes();

    const server = app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
      console.log(`Environment : ${process.env.NODE_ENV}`);
    });
    server.requestTimeout = 135_000;
    server.headersTimeout = 140_000;
    server.keepAliveTimeout = 65_000;

    const cleanupInterval = setInterval(() => {
      processPendingImageCleanup().catch((error) =>
        console.error("Image cleanup worker failed:", error.message),
      );
    }, 60_000);
    cleanupInterval.unref();
    processPendingImageCleanup().catch((error) =>
      console.error("Initial image cleanup worker failed:", error.message),
    );
    const reconciliationInterval = setInterval(
      () => {
        reconcileUnreferencedImageKitFiles().catch((error) =>
          console.error("Image reconciliation failed:", error.message),
        );
      },
      60 * 60 * 1000,
    );
    reconciliationInterval.unref();

    const shutdown = (signal) => {
      console.log(`${signal} received   shutting down gracefully...`);
      clearInterval(cleanupInterval);
      clearInterval(reconciliationInterval);
      closeRedis().catch(() => {});
      // Let the next boot reclaim this worker's in-flight cleanup tasks
      // immediately instead of waiting out their leases.
      releaseWorkerLeases().catch(() => {});
      server.close(() => {
        console.log("HTTP server closed.");
        process.exit(0);
      });
      setTimeout(() => {
        console.error("Forced exit after 30s timeout.");
        process.exit(1);
      }, 30_000);
    };

    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("unhandledRejection", (reason) => {
      console.error("Unhandled Rejection (server kept running):", reason);
    });
    process.on("uncaughtException", (err) => {
      console.error("Uncaught Exception:", err);
      shutdown("uncaughtException");
    });
  } catch (error) {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  }
};

startServer();
