const User = require("../models/user.model");
const Problem = require("../models/problem.model");
const Submission = require("../models/submission.model");
const { connection } = require("../config/redis");

const CACHE_KEY = "stats:public";
const TTL_SECONDS = 60;

// Public, unauthenticated snapshot for the landing page — real counts, not
// placeholder marketing numbers.
exports.getPublicStats = async (req, res) => {
    try {
        const cached = await connection.get(CACHE_KEY).catch(() => null);
        if (cached) {
            return res.json({ success: true, data: JSON.parse(cached) });
        }

        const [users, problems, submissions, battleWinTotal] = await Promise.all([
            User.countDocuments(),
            Problem.countDocuments(),
            Submission.countDocuments(),
            User.aggregate([{ $group: { _id: null, total: { $sum: "$battleWins" } } }]),
        ]);

        const data = {
            operators: users,
            problems,
            submissions,
            battles: battleWinTotal[0]?.total || 0,
        };

        connection.set(CACHE_KEY, JSON.stringify(data), "EX", TTL_SECONDS).catch(() => {});

        res.json({ success: true, data });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
