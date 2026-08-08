const jwt = require("jsonwebtoken");
const cookie = require("cookie");
const User = require("../models/user.model");

// The JWT lives in an httpOnly cookie now (see auth.controller.js), so it's
// unreadable from client JS — Socket.IO's handshake still carries the raw
// Cookie header though, so we parse it out server-side instead of trusting
// a client-supplied handshake.auth.token.
module.exports = async (socket, next) => {
    try {
        const rawCookie = socket.handshake.headers?.cookie;
        const token = rawCookie ? cookie.parseCookie(rawCookie).token : null;

        if (!token) {
            return next(new Error("Authentication token missing"));
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const targetUserId = decoded.id || decoded._id;

        const user = await User.findById(targetUserId).select("-password");

        if (!user) {
            return next(new Error("User not found"));
        }

        if (user.banned) {
            return next(new Error("This account has been suspended."));
        }

        // socket.data is the Socket.IO-blessed place for per-connection
        // state; every handler trusts this over anything the client sends.
        socket.data.user = user;

        next();
    } catch (error) {
        next(new Error("Authentication failed"));
    }
};
