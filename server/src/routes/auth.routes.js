const express = require("express");

const router = express.Router();

const authController = require("../controllers/auth.controller");
const { authLimiter } = require("../middleware/rateLimit.middleware");
const { auth } = require("../middleware/auth.middleware");
const { passport, isGoogleEnabled, isGithubEnabled } = require("../config/passport");
const { cookieOptions } = require("../utils/authCookie");

const {
    registerValidator,
    loginValidator
} = require("../validators/auth.validator");

const CLIENT_URL = (process.env.CLIENT_URL || "http://localhost:5173").split(",")[0].trim();

function oauthCallback(strategyName) {
    return (req, res, next) => {
        passport.authenticate(strategyName, { session: false }, (err, user) => {
            if (err || !user) {
                return res.redirect(`${CLIENT_URL}/login?error=oauth_failed`);
            }
            const token = user.generateToken();
            res.cookie("token", token, cookieOptions());
            res.redirect(`${CLIENT_URL}/dashboard`);
        })(req, res, next);
    };
}

router.post(
    "/register",
    authLimiter,
    registerValidator,
    authController.register
);

router.post(
    "/login",
    authLimiter,
    loginValidator,
    authController.login
);

router.get("/me", auth, authController.me);

router.post("/logout", authController.logout);

// --- OAuth (inert until GOOGLE_/GITHUB_CLIENT_ID+SECRET are set in .env) ---

router.get("/google", (req, res, next) => {
    if (!isGoogleEnabled) {
        return res.status(503).json({ success: false, message: "Google sign-in is not configured" });
    }
    passport.authenticate("google", { scope: ["profile", "email"], session: false })(req, res, next);
});

router.get("/google/callback", (req, res, next) => {
    if (!isGoogleEnabled) return res.redirect(`${CLIENT_URL}/login?error=oauth_not_configured`);
    oauthCallback("google")(req, res, next);
});

router.get("/github", (req, res, next) => {
    if (!isGithubEnabled) {
        return res.status(503).json({ success: false, message: "GitHub sign-in is not configured" });
    }
    passport.authenticate("github", { scope: ["user:email"], session: false })(req, res, next);
});

router.get("/github/callback", (req, res, next) => {
    if (!isGithubEnabled) return res.redirect(`${CLIENT_URL}/login?error=oauth_not_configured`);
    oauthCallback("github")(req, res, next);
});

// Lets the client know which OAuth buttons to render without hardcoding it.
router.get("/oauth/status", (req, res) => {
    res.json({ success: true, google: isGoogleEnabled, github: isGithubEnabled });
});

module.exports = router;