const User = require("../models/user.model");
const Problem = require("../models/problem.model");
const Submission = require("../models/submission.model");
const Contest = require("../models/contest.model");
const Tournament = require("../models/tournament.model");

const DAYS_BACK = 30;

function dayKey(date) {
    return new Date(date).toISOString().slice(0, 10); // "YYYY-MM-DD"
}

// Fills in zero-count days so the client can render a continuous chart
// instead of having to reconstruct the date range itself.
function fillDailySeries(counts, days) {
    const series = [];
    const now = new Date();
    for (let i = days - 1; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        const key = dayKey(d);
        series.push({ date: key, count: counts.get(key) || 0 });
    }
    return series;
}

// GET /api/admin/analytics — admin-only overview: headline counts,
// submissions-per-day, verdict breakdown, and top problems by
// attempts/solves. Every query here is a simple count/group — no need for
// a dedicated analytics collection at this scale.
exports.overview = async (req, res) => {
    try {
        const since = new Date();
        since.setDate(since.getDate() - DAYS_BACK);

        const [
            totalUsers,
            totalProblems,
            totalSubmissions,
            liveContests,
            liveTournaments,
            submissionsByDayRaw,
            signupsByDayRaw,
            verdictBreakdownRaw,
            topAttemptedRaw,
            topSolvedRaw,
        ] = await Promise.all([
            User.countDocuments(),
            Problem.countDocuments(),
            Submission.countDocuments(),
            Contest.countDocuments({ startTime: { $lte: new Date() }, endTime: { $gte: new Date() } }),
            Tournament.countDocuments({ startTime: { $lte: new Date() }, endTime: { $gte: new Date() } }),
            Submission.aggregate([
                { $match: { createdAt: { $gte: since } } },
                { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, count: { $sum: 1 } } },
            ]),
            User.aggregate([
                { $match: { createdAt: { $gte: since } } },
                { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, count: { $sum: 1 } } },
            ]),
            Submission.aggregate([
                { $group: { _id: "$verdict", count: { $sum: 1 } } },
            ]),
            Submission.aggregate([
                { $group: { _id: "$problem", attempts: { $sum: 1 } } },
                { $sort: { attempts: -1 } },
                { $limit: 10 },
                { $lookup: { from: "problems", localField: "_id", foreignField: "_id", as: "problem" } },
                { $unwind: "$problem" },
                { $project: { title: "$problem.title", slug: "$problem.slug", attempts: 1 } },
            ]),
            Submission.aggregate([
                { $match: { verdict: "Accepted" } },
                { $group: { _id: "$problem", solves: { $sum: 1 } } },
                { $sort: { solves: -1 } },
                { $limit: 10 },
                { $lookup: { from: "problems", localField: "_id", foreignField: "_id", as: "problem" } },
                { $unwind: "$problem" },
                { $project: { title: "$problem.title", slug: "$problem.slug", solves: 1 } },
            ]),
        ]);

        const submissionsByDayMap = new Map(submissionsByDayRaw.map((r) => [r._id, r.count]));
        const signupsByDayMap = new Map(signupsByDayRaw.map((r) => [r._id, r.count]));

        res.json({
            success: true,
            data: {
                totals: { users: totalUsers, problems: totalProblems, submissions: totalSubmissions, liveContests, liveTournaments },
                submissionsByDay: fillDailySeries(submissionsByDayMap, DAYS_BACK),
                signupsByDay: fillDailySeries(signupsByDayMap, DAYS_BACK),
                verdictBreakdown: verdictBreakdownRaw.map((r) => ({ verdict: r._id, count: r.count })),
                topAttemptedProblems: topAttemptedRaw,
                topSolvedProblems: topSolvedRaw,
            },
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
