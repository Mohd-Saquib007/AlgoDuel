const Contest = require("../models/contest.model");
const Submission = require("../models/submission.model");

function contestStatus(contest) {
    const now = Date.now();
    if (now < new Date(contest.startTime).getTime()) return "upcoming";
    if (now > new Date(contest.endTime).getTime()) return "ended";
    return "live";
}

exports.list = async (req, res) => {
    try {
        const contests = await Contest.find()
            .select("title slug description startTime endTime problems")
            .sort({ startTime: -1 })
            .lean();

        const data = contests.map((c) => ({
            ...c,
            problemCount: c.problems?.length || 0,
            problems: undefined,
            status: contestStatus(c),
        }));

        res.json({ success: true, data });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getBySlug = async (req, res) => {
    try {
        const contest = await Contest.findOne({ slug: req.params.slug })
            .populate("problems.problem", "title slug difficulty");

        if (!contest) {
            return res.status(404).json({ success: false, message: "Contest not found" });
        }

        const status = contestStatus(contest);

        // Problem list is only revealed once the contest has actually
        // started — no peeking at upcoming-contest problems early.
        const problems = status === "upcoming" ? [] : contest.problems;

        res.json({
            success: true,
            data: {
                _id: contest._id,
                title: contest.title,
                slug: contest.slug,
                description: contest.description,
                startTime: contest.startTime,
                endTime: contest.endTime,
                status,
                problems,
            },
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.create = async (req, res) => {
    try {
        const { title, slug, description, startTime, endTime, problems } = req.body;

        if (!title || !slug || !startTime || !endTime || !Array.isArray(problems) || !problems.length) {
            return res.status(400).json({
                success: false,
                message: "title, slug, startTime, endTime, and at least one problem are required",
            });
        }

        if (new Date(endTime) <= new Date(startTime)) {
            return res.status(400).json({ success: false, message: "endTime must be after startTime" });
        }

        const contest = await Contest.create({
            title,
            slug,
            description,
            startTime,
            endTime,
            problems: problems.map((p, i) => ({ problem: p.problem || p, order: p.order ?? i })),
            createdBy: req.user._id,
        });

        res.status(201).json({ success: true, data: contest });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// GET /api/contests/:slug/scoreboard — live standings computed from
// Accepted submissions on the contest's problems within its time window.
// Note: this counts any Accepted submission in that window, including ones
// made outside a dedicated "contest mode" UI — there's no separate
// contest-tagged submission flow yet, so the time window is the boundary.
exports.getScoreboard = async (req, res) => {
    try {
        const contest = await Contest.findOne({ slug: req.params.slug });
        if (!contest) {
            return res.status(404).json({ success: false, message: "Contest not found" });
        }

        const problemIds = contest.problems.map((p) => p.problem);

        const submissions = await Submission.find({
            problem: { $in: problemIds },
            verdict: "Accepted",
            createdAt: { $gte: contest.startTime, $lte: contest.endTime },
        })
            .sort({ createdAt: 1 })
            .populate("user", "username")
            .lean();

        const board = new Map();
        for (const sub of submissions) {
            if (!sub.user) continue;
            const uid = String(sub.user._id);
            if (!board.has(uid)) {
                board.set(uid, { userId: uid, username: sub.user.username, solved: new Set(), totalTimeMs: 0 });
            }
            const entry = board.get(uid);
            const pid = String(sub.problem);
            if (!entry.solved.has(pid)) {
                entry.solved.add(pid);
                entry.totalTimeMs += new Date(sub.createdAt).getTime() - new Date(contest.startTime).getTime();
            }
        }

        const rows = Array.from(board.values())
            .map((e) => ({
                userId: e.userId,
                username: e.username,
                solvedCount: e.solved.size,
                totalTimeMs: e.totalTimeMs,
            }))
            .sort((a, b) => b.solvedCount - a.solvedCount || a.totalTimeMs - b.totalTimeMs)
            .map((row, i) => ({ rank: i + 1, ...row }));

        res.json({ success: true, data: rows });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
