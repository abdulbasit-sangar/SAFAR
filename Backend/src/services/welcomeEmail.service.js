// One-time welcome email orchestration.
//
// Called ONLY at the moment a brand-new account becomes usable:
//   - Google sign-up: immediately after the account is created
//   - Email/password: after the email verification code is confirmed
// It is never called on ordinary sign-in, so existing users never
// receive it. The send is claimed atomically on the user record
// (welcomeEmailSentAt) before sending, so retries, races and repeated
// calls can never produce a duplicate. Any failure is logged and
// swallowed   welcome email must never interrupt account creation
// or login.
import Admin from "../models/admin.model.js";
import { isEmailConfigured, sendWelcomeEmail } from "./email.service.js";

export const sendWelcomeEmailOnce = async (seller, deps = {}) => {
  try {
    if (!seller?._id || !seller?.email)
      return { sent: false, reason: "no-seller" };
    const configured = deps.isEmailConfigured
      ? deps.isEmailConfigured()
      : isEmailConfigured();
    if (!configured) return { sent: false, reason: "email-not-configured" };

    // Atomic claim: only the caller that flips welcomeEmailSentAt from
    // unset to a timestamp may send. Everyone else sees null.
    const claimed = await Admin.findOneAndUpdate(
      { _id: seller._id, welcomeEmailSentAt: { $exists: false } },
      { $set: { welcomeEmailSentAt: new Date() } },
      { new: true },
    );
    if (!claimed) return { sent: false, reason: "already-sent" };

    const send = deps.sendWelcomeEmail || sendWelcomeEmail;
    await send({ to: seller.email, name: seller.username });
    return { sent: true };
  } catch (err) {
    console.error(`[welcome-email] failed: ${err.message}`);
    return { sent: false, reason: "send-failed" };
  }
};
