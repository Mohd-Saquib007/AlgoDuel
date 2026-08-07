const { connection } = require("../config/redis");

// Only the default view (page 1, no search, default page size) is worth
// caching — it's the overwhelming majority of leaderboard traffic. Every
// other query (search, deeper pages) just hits the DB directly, which is
// fine now that it's indexed (see user.model.js).
const CACHE_KEY = "leaderboard:page1";
const TTL_SECONDS = 30;

async function getCachedPage1() {
    try {
        const raw = await connection.get(CACHE_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch (err) {
        console.error("[leaderboardCache] get failed:", err.message);
        return null;
    }
}

async function setCachedPage1(payload) {
    try {
        await connection.set(CACHE_KEY, JSON.stringify(payload), "EX", TTL_SECONDS);
    } catch (err) {
        console.error("[leaderboardCache] set failed:", err.message);
    }
}

// Called whenever a battle settles (win/draw/forfeit) so stale rankings
// don't linger for the full TTL after a rating-affecting event.
async function invalidatePage1() {
    try {
        await connection.del(CACHE_KEY);
    } catch (err) {
        console.error("[leaderboardCache] invalidate failed:", err.message);
    }
}

module.exports = { getCachedPage1, setCachedPage1, invalidatePage1 };
