const rateLimit = require("express-rate-limit");

// Tight: brute-force/credential-stuffing protection on login & register.
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many attempts, please try again later." },
});

// Moderate: code execution is expensive (spawns a Docker container) — cap
// per-IP submission bursts without blocking normal practice/battle usage.
const executionLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many execution requests, slow down." },
});

// Loose: general API traffic backstop.
const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 120,
    standardHeaders: true,
    legacyHeaders: false,
});

module.exports = { authLimiter, executionLimiter, apiLimiter };
