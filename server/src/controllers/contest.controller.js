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

// GET /api/contests/admin/:id — admin-only, always returns full problem
// data regardless of status (getBySlug intentionally blanks it pre-start
// for regular users — admins editing the contest need to see it).
exports.getById = async (req, res) => {
    try {
        const contest = await Contest.findById(req.params.id)
            .populate("problems.problem", "title slug difficulty");

        if (!contest) {
            return res.status(404).json({ success: false, message: "Contest not found" });
        }

        res.json({ success: true, data: { ...contest.toObject(), status: contestStatus(contest) } });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// PUT /api/contests/:id — admin-only.
exports.update = async (req, res) => {
    try {
        const { title, slug, description, startTime, endTime, problems } = req.body;

        const update = {};
        if (title !== undefined) update.title = title;
        if (slug !== undefined) update.slug = slug;
        if (description !== undefined) update.description = description;
        if (startTime !== undefined) update.startTime = startTime;
        if (endTime !== undefined) update.endTime = endTime;
        if (problems !== undefined) {
            update.problems = problems.map((p, i) => ({ problem: p.problem || p, order: p.order ?? i }));
        }

        if (update.startTime && update.endTime && new Date(update.endTime) <= new Date(update.startTime)) {
            return res.status(400).json({ success: false, message: "endTime must be after startTime" });
        }

        const contest = await Contest.findByIdAndUpdate(req.params.id, update, {
            new: true,
            runValidators: true,
        });

        if (!contest) {
            return res.status(404).json({ success: false, message: "Contest not found" });
        }

        res.json({ success: true, data: contest });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// DELETE /api/contests/:id — admin-only.
exports.remove = async (req, res) => {
    try {
        const contest = await Contest.findByIdAndDelete(req.params.id);

        if (!contest) {
            return res.status(404).json({ success: false, message: "Contest not found" });
        }

        res.json({ success: true, message: "Contest deleted successfully" });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// GET /api/contests/:slug/scoreboard — live standings computed from
// Accepted submissions tagged with this contest (Submission.contest, set by
// submission.controller.js only when the submission was made through the
// contest workspace while the contest is live and covers that problem) —
// NOT just any Accepted submission to the same problem in the time window,
// which would double-count regular practice-mode solves.
exports.getScoreboard = async (req, res) => {
    try {
        const contest = await Contest.findOne({ slug: req.params.slug });
        if (!contest) {
            return res.status(404).json({ success: false, message: "Contest not found" });
        }

        const submissions = await Submission.find({
            contest: contest._id,
            verdict: "Accepted",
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
