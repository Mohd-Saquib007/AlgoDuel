const jwt = require("jsonwebtoken");
const User = require("../models/user.model");

function extractToken(req) {
    if (req.cookies?.token) {
        return req.cookies.token;
    }

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
        return authHeader.split(" ")[1];
    }

    return null;
}

async function auth(req, res, next) {
    try {
        const token = extractToken(req);

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Authorization token missing"
            });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // FIXED: Explicitly fallback to checking both decoded property names
        const targetUserId = decoded.id || decoded._id;

        if (!targetUserId) {
            return res.status(401).json({
                success: false,
                message: "Invalid token payload structure"
            });
        }

        const user = await User.findById(targetUserId).select("-password");

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "User account no longer exists in database"
            });
        }

        if (user.banned) {
            return res.status(403).json({
                success: false,
                message: "This account has been suspended."
            });
        }

        // Attach user schema parameters cleanly to your request context pipeline
        req.user = user;
        next();
    } catch (error) {
        console.error("Auth Middleware Error:", error.message);
        return res.status(401).json({
            success: false,
            message: "Invalid or expired token signature"
        });
    }
}

// Same as auth(), but never rejects the request when no/invalid token is
// present — it just leaves req.user unset. Used on public routes that need
// to know "is this an admin?" without requiring everyone else to log in.
async function optionalAuth(req, res, next) {
    try {
        const token = extractToken(req);
        if (!token) {
            return next();
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const targetUserId = decoded.id || decoded._id;
        if (!targetUserId) {
            return next();
        }

        const user = await User.findById(targetUserId).select("-password");
        if (user && !user.banned) {
            req.user = user;
        }
        next();
    } catch (error) {
        next();
    }
}

module.exports = auth;
module.exports.auth = auth;
module.exports.optionalAuth = optionalAuth;