const express = require("express");
const mongoose = require("mongoose");
const { connection: redis } = require("../config/redis");

const router = express.Router();

async function withTimeout(promise, ms) {
    let timer;
    const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("timed out")), ms);
    });
    try {
        return await Promise.race([promise, timeout]);
    } finally {
        clearTimeout(timer);
    }
}

// GET /api/health — a REAL liveness check, not just "the process didn't
// crash." Pings Mongo and Redis directly (both are hard dependencies —
// see server/src/config/redis.js's callers) so the 5-minute monitoring
// cron (deploy/health-monitor.js) can tell "server up but DB unreachable"
// apart from "everything's fine," instead of just polling a static 200.
router.get("/health", async (req, res) => {
    const checks = {};
    let healthy = true;

    const mongoStart = Date.now();
    try {
        if (mongoose.connection.readyState !== 1) throw new Error(`readyState=${mongoose.connection.readyState}`);
        await withTimeout(mongoose.connection.db.admin().ping(), 3000);
        checks.mongo = { status: "up", latencyMs: Date.now() - mongoStart };
    } catch (error) {
        healthy = false;
        checks.mongo = { status: "down", error: error.message };
    }

    const redisStart = Date.now();
    try {
        await withTimeout(redis.ping(), 3000);
        checks.redis = { status: "up", latencyMs: Date.now() - redisStart };
    } catch (error) {
        healthy = false;
        checks.redis = { status: "down", error: error.message };
    }

    res.status(healthy ? 200 : 503).json({
        success: healthy,
        status: healthy ? "ok" : "degraded",
        uptimeSeconds: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
        checks,
    });
});

module.exports = router;
