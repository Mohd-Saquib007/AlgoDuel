const passport = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;
const GitHubStrategy = require("passport-github2").Strategy;
const User = require("../models/user.model");

async function slugifyUsername(seed) {
    const base = String(seed || "operator")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "")
        .slice(0, 20) || "operator";

    let username = base;
    let suffix = 0;
    // eslint-disable-next-line no-await-in-loop
    while (await User.findOne({ username })) {
        suffix += 1;
        username = `${base}${suffix}`;
    }
    return username;
}

// Shared find-or-create for both providers — links to an existing local
// account by email if one exists, otherwise creates a fresh (passwordless)
// account.
async function findOrCreateOAuthUser({ provider, providerId, email, displayName }) {
    const idField = provider === "google" ? "googleId" : "githubId";

    let user = await User.findOne({ [idField]: providerId });
    if (user) return user;

    if (email) {
        user = await User.findOne({ email });
        if (user) {
            user[idField] = providerId;
            await user.save();
            return user;
        }
    }

    const username = await slugifyUsername(displayName || email?.split("@")[0]);

    user = await User.create({
        username,
        email: email || `${provider}-${providerId}@oauth.algoduel.local`,
        [idField]: providerId,
    });

    return user;
}

const isGoogleEnabled = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
const isGithubEnabled = !!(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET);

if (isGoogleEnabled) {
    passport.use(new GoogleStrategy(
        {
            clientID: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
            callbackURL: process.env.GOOGLE_CALLBACK_URL || "/api/auth/google/callback",
        },
        async (accessToken, refreshToken, profile, done) => {
            try {
                const user = await findOrCreateOAuthUser({
                    provider: "google",
                    providerId: profile.id,
                    email: profile.emails?.[0]?.value,
                    displayName: profile.displayName,
                });
                done(null, user);
            } catch (err) {
                done(err);
            }
        }
    ));
} else {
    console.warn("[oauth] GOOGLE_CLIENT_ID/SECRET not set — Google sign-in disabled");
}

if (isGithubEnabled) {
    passport.use(new GitHubStrategy(
        {
            clientID: process.env.GITHUB_CLIENT_ID,
            clientSecret: process.env.GITHUB_CLIENT_SECRET,
            callbackURL: process.env.GITHUB_CALLBACK_URL || "/api/auth/github/callback",
            scope: ["user:email"],
        },
        async (accessToken, refreshToken, profile, done) => {
            try {
                const user = await findOrCreateOAuthUser({
                    provider: "github",
                    providerId: profile.id,
                    email: profile.emails?.[0]?.value,
                    displayName: profile.username || profile.displayName,
                });
                done(null, user);
            } catch (err) {
                done(err);
            }
        }
    ));
} else {
    console.warn("[oauth] GITHUB_CLIENT_ID/SECRET not set — GitHub sign-in disabled");
}

module.exports = { passport, isGoogleEnabled, isGithubEnabled };
