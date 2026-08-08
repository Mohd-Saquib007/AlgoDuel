const Notification = require("../models/notification.model");

// Creates a Notification doc and pushes it live to the user's per-connection
// socket room (`user_<id>`, joined in socket.service.js on connect) if
// they're online — the doc is the durable record either way, the push is
// just the "don't make them refresh" nicety. Never lets a notification
// failure break the caller's real work (settling a match, posting a reply),
// so this always swallows its own errors.
async function notifyUser(io, userId, { type, title, message = "", link = null }) {
  try {
    const doc = await Notification.create({ user: userId, type, title, message, link });
    io?.to(`user_${userId}`).emit("notification", doc);
  } catch (err) {
    console.error("[notify] Failed to create/send notification:", err.message);
  }
}

module.exports = { notifyUser };
