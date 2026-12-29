// New service: sends transactional emails via SMTP (nodemailer).
// No email service existed in the project before this   kept minimal and
// scoped to what the password-reset flow needs.
import nodemailer from "nodemailer";

let transporter = null;

// Lazily created so a missing SMTP config doesn't crash the app at boot
// it only surfaces when an email actually needs to be sent.
const getTransporter = () => {
  if (transporter) return transporter;

  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465, // true for 465, false for other ports
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  return transporter;
};

/**
 * Sends the password-reset OTP email to an admin.
 * Branded consistently with the "SALAR MOTORS" product name.
 */
export const sendPasswordResetOtpEmail = async ({ to, otp }) => {
  const fromAddress = process.env.SMTP_FROM || process.env.SMTP_USER;

  const subject = "Salar Motors   Password Reset Verification";

  const text = `SALAR MOTORS
Password Reset Verification

Your verification code is:

${otp}

This code expires in 1 minute.

If you did not request a password reset, you can safely ignore this email.`;

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #1a1a1a;">
      <p style="letter-spacing: 2px; font-size: 12px; text-transform: uppercase; color: #a67c3d; margin-bottom: 4px;">Salar Motors</p>
      <h2 style="margin-top: 0;">Password Reset Verification</h2>
      <p>Your verification code is:</p>
      <p style="font-size: 32px; font-weight: bold; letter-spacing: 6px; margin: 16px 0;">${otp}</p>
      <p style="color: #555;">This code expires in 1 minute.</p>
      <p style="color: #888; font-size: 13px;">If you did not request a password reset, you can safely ignore this email.</p>
    </div>
  `;

  await getTransporter().sendMail({
    from: fromAddress,
    to,
    subject,
    text,
    html,
  });
};

export const isEmailConfigured = () =>
  Boolean(
    process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS,
  );

/**
 * Sends the seller registration email-verification code (6 digits,
 * 10 minutes). Reuses the same transporter/config as password reset
 * no second email provider or transporter introduced.
 */
export const sendSellerEmailVerificationOtpEmail = async ({ to, otp }) => {
  const fromAddress = process.env.SMTP_FROM || process.env.SMTP_USER;

  const subject = "Safar   Verify Your Seller Account Email";

  const text = `SAFAR
Seller Account Email Verification

Your verification code is:

${otp}

Enter this code on the sign-up page to open your seller dashboard.
This code expires in 10 minutes.

If you did not request a seller account, you can safely ignore this email.`;

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #1a1a1a;">
      <p style="letter-spacing: 2px; font-size: 12px; text-transform: uppercase; color: #2563eb; margin-bottom: 4px;">Safar</p>
      <h2 style="margin-top: 0;">Verify Your Seller Account Email</h2>
      <p>Your verification code is:</p>
      <p style="font-size: 32px; font-weight: bold; letter-spacing: 6px; margin: 16px 0;">${otp}</p>
      <p style="color: #555;">Enter this code on the sign-up page to open your seller dashboard. This code expires in 10 minutes.</p>
      <p style="color: #888; font-size: 13px;">If you did not request a seller account, you can safely ignore this email.</p>
    </div>
  `;

  await getTransporter().sendMail({
    from: fromAddress,
    to,
    subject,
    text,
    html,
  });
};

// Legacy name kept for any existing importers.
export const sendManagerVerificationOtpEmail =
  sendSellerEmailVerificationOtpEmail;

/**
 * Generic decision/notification email (seller verification, listing
 * review). Plain text + minimal HTML, same transporter as OTP mail.
 * Callers treat failures as best-effort (in-app notification is primary).
 */
export const sendNotificationEmail = async ({ to, subject, message }) => {
  const fromAddress = process.env.SMTP_FROM || process.env.SMTP_USER;
  const frontendUrl = (process.env.FRONTEND_URL || "").replace(/\/$/, "");
  const text = `SAFAR\n\n${message}\n\n${frontendUrl ? `Open SAFAR: ${frontendUrl}/seller/dashboard\n` : ""}`;
  const escapeHtml = (v) =>
    String(v).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #1a1a1a;">
      <p style="letter-spacing: 2px; font-size: 12px; text-transform: uppercase; color: #2563eb; margin-bottom: 4px;">Safar</p>
      <p style="color: #333; line-height: 1.6;">${escapeHtml(message)}</p>
      ${frontendUrl ? `<p><a href="${frontendUrl}/seller/dashboard" style="color: #2563eb;">Open your seller dashboard</a></p>` : ""}
    </div>
  `;
  await getTransporter().sendMail({
    from: fromAddress,
    to,
    subject: `Safar   ${subject}`,
    text,
    html,
  });
};

const escapeEmailHtml = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );

/**
 * One-time welcome email for a brand-new SAFAR account. Sent by
 * welcomeEmail.service.js only after the send is claimed atomically on
 * the user record, so it can never be sent twice. Blue-and-white SAFAR
 * branding, mobile-responsive table-free layout, plain-text fallback.
 */
export const sendWelcomeEmail = async ({ to, name }) => {
  const fromAddress = process.env.SMTP_FROM || process.env.SMTP_USER;
  const frontendUrl = (
    process.env.FRONTEND_URL || "https://safar-baed.onrender.com"
  ).replace(/\/$/, "");
  const firstName =
    String(name || "")
      .trim()
      .split(/\s+/)[0] || "there";
  const subject = "Welcome to SAFAR   your account is ready";

  const text = `SAFAR\n\nWelcome to SAFAR, ${firstName}!\n\nYour account has been created successfully.\n\nSAFAR is an online marketplace for discovering and buying newly imported vehicles, available cars, and upcoming arrivals   all in one place.\n\nExplore SAFAR: ${frontendUrl}\n\nThank you for joining SAFAR. We are glad to have you with us.\n\n  The SAFAR Team`;

  const html = `
  <div style="margin:0;padding:24px 12px;background:#eff6ff;font-family:Arial,Helvetica,sans-serif;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #dbeafe;">
      <div style="background:#ffffff;padding:28px 32px 8px;text-align:center;">
        <img src="${frontendUrl}/safar-logo.svg" alt="SAFAR" width="160" style="max-width:160px;height:auto;display:block;margin:0 auto;" />
      </div>
      <div style="padding:16px 32px 32px;color:#0f172a;text-align:center;">
        <h1 style="margin:8px 0 12px;font-size:26px;line-height:1.25;color:#1d4ed8;">Welcome to SAFAR, ${escapeEmailHtml(firstName)}!</h1>
        <p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#334155;">Your account has been created successfully.</p>
        <p style="margin:0 0 24px;font-size:16px;line-height:1.6;color:#334155;">
          SAFAR is an online marketplace for discovering and buying
          <strong>newly imported vehicles</strong>, <strong>available cars</strong>,
          and <strong>upcoming arrivals</strong>   all in one place.
        </p>
        <p style="margin:0 0 28px;">
          <a href="${frontendUrl}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:bold;font-size:16px;padding:14px 32px;border-radius:10px;">Explore SAFAR</a>
        </p>
        <p style="margin:0;font-size:14px;line-height:1.6;color:#64748b;">Thank you for joining SAFAR. We are glad to have you with us.</p>
        <p style="margin:16px 0 0;font-size:14px;color:#64748b;">  The SAFAR Team</p>
      </div>
      <div style="background:#1d4ed8;padding:14px 32px;text-align:center;">
        <span style="color:#ffffff;font-size:12px;letter-spacing:2px;text-transform:uppercase;">SAFAR &middot; Imported Vehicles Marketplace</span>
      </div>
    </div>
  </div>`;

  await getTransporter().sendMail({
    from: fromAddress,
    to,
    subject,
    text,
    html,
  });
};
