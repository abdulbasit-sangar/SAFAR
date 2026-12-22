import Notification from "../models/notification.model.js";
import ActivityLog from "../models/activityLog.model.js";
import Admin from "../models/admin.model.js";
import { sendNotificationEmail } from "./email.service.js";

// Best-effort by design: a notification/email/activity-log failure must
// never fail the decision that triggered it (approve/reject already
// committed). Failures are logged server-side only.
export const notifyUser = async ({ recipient, type, title, message, link, email }) => {
  try {
    await Notification.create({ recipient, type, title, message, link });
  } catch (err) {
    console.error(`[notify] in-app notification failed: ${err.message}`);
  }
  if (email) {
    try {
      const user = await Admin.findById(recipient).select("email").lean();
      if (user?.email) {
        await sendNotificationEmail({ to: user.email, subject: title, message });
      }
    } catch (err) {
      console.error(`[notify] email failed: ${err.message}`);
    }
  }
};

export const notifySuperadmins = async ({ type, title, message, link }) => {
  try {
    const admins = await Admin.find({ role: "superadmin", isActive: true })
      .select("_id")
      .lean();
    await Promise.all(
      admins.map((a) =>
        notifyUser({ recipient: a._id, type, title, message, link }),
      ),
    );
  } catch (err) {
    console.error(`[notify] superadmin notification failed: ${err.message}`);
  }
};

export const logActivity = async ({ actor, actorRole, action, targetType, targetId, details }) => {
  try {
    await ActivityLog.create({ actor, actorRole, action, targetType, targetId, details });
  } catch (err) {
    console.error(`[activity] log failed: ${err.message}`);
  }
};
