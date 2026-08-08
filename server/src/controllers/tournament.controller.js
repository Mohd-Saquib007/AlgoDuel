const Tournament = require("../models/tournament.model");
const TournamentResult = require("../models/tournamentResult.model");
const arenaService = require("../services/arena.service");

function tournamentStatus(tournament) {
    const now = Date.now();
    if (now < new Date(tournament.startTime).getTime()) return "upcoming";
    if (now > new Date(tournament.endTime).getTime()) return "ended";
    return "live";
}

exports.list = async (req, res) => {
    try {
        const tournaments = await Tournament.find()
            .select("title slug description format startTime endTime problems settings")
            .sort({ startTime: -1 })
            .lean();

        const data = tournaments.map((t) => ({
            ...t,
            problemCount: t.problems?.length || 0,
            problems: undefined,
            status: tournamentStatus(t),
        }));

        res.json({ success: true, data });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getBySlug = async (req, res) => {
    try {
        const tournament = await Tournament.findOne({ slug: req.params.slug })
            .populate("problems.problem", "title slug difficulty");

        if (!tournament) {
            return res.status(404).json({ success: false, message: "Tournament not found" });
        }

        const status = tournamentStatus(tournament);

        // Upcoming: no peeking at the problem set at all, same as contests.
        // Live: reveal every problem's title/slug/difficulty, but flag ones
        // that haven't unlocked yet so the UI can gate them — grading is
        // separately re-gated server-side in submission.controller.js.
        let problems = [];
        if (status === "live") {
            const startMs = new Date(tournament.startTime).getTime();
            problems = tournament.problems
                .slice()
                .sort((a, b) => a.order - b.order)
                .map((entry) => {
                    const unlocksAt = new Date(startMs + (entry.unlockOffsetSeconds || 0) * 1000);
                    const locked = Date.now() < unlocksAt.getTime();
                    return {
                        problem: entry.problem,
                        order: entry.order,
                        points: entry.points,
                        locked,
                        unlocksAt,
                    };
                });
        } else if (status === "ended") {
            problems = tournament.problems.slice().sort((a, b) => a.order - b.order);
        }

        res.json({
            success: true,
            data: {
                _id: tournament._id,
                title: tournament.title,
                slug: tournament.slug,
                description: tournament.description,
                format: tournament.format,
                startTime: tournament.startTime,
                endTime: tournament.endTime,
                settings: tournament.settings,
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
        const { title, slug, description, format, startTime, endTime, problems, settings } = req.body;

        if (!title || !slug || !startTime || !endTime || !Array.isArray(problems) || !problems.length) {
            return res.status(400).json({
                success: false,
                message: "title, slug, startTime, endTime, and at least one problem are required",
            });
        }

        if (format && format !== "arena") {
            return res.status(400).json({
                success: false,
                message: `Unsupported tournament format '${format}' — only 'arena' is implemented so far.`,
            });
        }

        if (new Date(endTime) <= new Date(startTime)) {
            return res.status(400).json({ success: false, message: "endTime must be after startTime" });
        }

        const tournament = await Tournament.create({
            title,
            slug,
            description,
            format: "arena",
            startTime,
            endTime,
            problems: problems.map((p, i) => ({
                problem: p.problem || p,
                points: p.points ?? null,
                order: p.order ?? i,
                unlockOffsetSeconds: p.unlockOffsetSeconds ?? 0,
            })),
            settings,
            createdBy: req.user._id,
        });

        res.status(201).json({ success: true, data: tournament });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// POST /api/tournaments/:slug/join — registers the caller into the live
// arena's participant map (idempotent; a no-op if already joined). This is
// what actually guarantees "late joiners start at zero" at the API layer,
// not just in the UI — createSubmission calls this too, so a REST-only
// client that never opens a socket still gets scored.
exports.join = async (req, res) => {
    try {
        const tournament = await Tournament.findOne({ slug: req.params.slug })
            .populate("problems.problem", "difficulty");

        if (!tournament) {
            return res.status(404).json({ success: false, message: "Tournament not found" });
        }

        const status = tournamentStatus(tournament);
        if (status !== "live") {
            return res.status(400).json({ success: false, message: `Tournament is ${status}, not live.` });
        }

        const arena = arenaService.getOrCreateArena(tournament);
        const participant = arenaService.joinArena(tournament._id, req.user);

        res.json({
            success: true,
            data: {
                tournamentId: tournament._id,
                score: participant.score,
                streak: participant.streak,
                solvedCount: participant.solvedProblemIds.size,
            },
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getLeaderboard = async (req, res) => {
    try {
        const tournament = await Tournament.findOne({ slug: req.params.slug });
        if (!tournament) {
            return res.status(404).json({ success: false, message: "Tournament not found" });
        }

        const status = tournamentStatus(tournament);

        if (status === "upcoming") {
            return res.json({ success: true, status, data: [] });
        }

        if (status === "live") {
            const { leaderboard, totalParticipants } = arenaService.getLeaderboardSnapshot(tournament._id, { limit: 50 });
            return res.json({ success: true, status, data: leaderboard, totalParticipants });
        }

        // Ended — read the permanent record instead of live state, which
        // has already been cleared by finalizeArena.
        const results = await TournamentResult.find({ tournament: tournament._id })
            .sort({ rank: 1 })
            .lean();

        res.json({ success: true, status, data: results });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
