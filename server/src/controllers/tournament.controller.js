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
            .select("title slug description format startTime endTime problemPool settings")
            .sort({ startTime: -1 })
            .lean();

        const data = tournaments.map((t) => ({
            ...t,
            problemPoolSize: t.problemPool?.length || 0,
            problemPool: undefined,
            status: tournamentStatus(t),
        }));

        res.json({ success: true, data });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getBySlug = async (req, res) => {
    try {
        const tournament = await Tournament.findOne({ slug: req.params.slug });

        if (!tournament) {
            return res.status(404).json({ success: false, message: "Tournament not found" });
        }

        const status = tournamentStatus(tournament);
        const liveStats = status === "live" ? arenaService.getArenaStats(tournament._id) : null;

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
                problemPoolSize: tournament.problemPool?.length || 0,
                status,
                liveStats,
            },
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.create = async (req, res) => {
    try {
        const { title, slug, description, format, startTime, endTime, problemPool, settings } = req.body;

        if (!title || !slug || !startTime || !endTime) {
            return res.status(400).json({
                success: false,
                message: "title, slug, startTime, and endTime are required",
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
            problemPool: Array.isArray(problemPool) ? problemPool : [],
            settings,
            createdBy: req.user._id,
        });

        res.status(201).json({ success: true, data: tournament });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// GET /api/tournaments/admin/:id — admin-only, full document for editing.
exports.getById = async (req, res) => {
    try {
        const tournament = await Tournament.findById(req.params.id);

        if (!tournament) {
            return res.status(404).json({ success: false, message: "Tournament not found" });
        }

        res.json({ success: true, data: { ...tournament.toObject(), status: tournamentStatus(tournament) } });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// PUT /api/tournaments/:id — admin-only. Refuses to touch the time window
// of a tournament that's currently live with an active arena — editing
// start/end mid-flight would desync the pairing engine's own endSweep timer
// from the stored document. Everything else (title/description/pool/
// settings) can still be edited freely even while live.
exports.update = async (req, res) => {
    try {
        const tournament = await Tournament.findById(req.params.id);
        if (!tournament) {
            return res.status(404).json({ success: false, message: "Tournament not found" });
        }

        const { title, slug, description, startTime, endTime, problemPool, settings } = req.body;
        const isLiveWithArena = tournamentStatus(tournament) === "live" && arenaService.activeArenas.has(String(tournament._id));

        if (isLiveWithArena && (
            (startTime && new Date(startTime).getTime() !== tournament.startTime.getTime()) ||
            (endTime && new Date(endTime).getTime() !== tournament.endTime.getTime())
        )) {
            return res.status(400).json({
                success: false,
                message: "This tournament is live with an active arena — its start/end time can't be changed mid-flight.",
            });
        }

        if (title !== undefined) tournament.title = title;
        if (slug !== undefined) tournament.slug = slug;
        if (description !== undefined) tournament.description = description;
        if (!isLiveWithArena && startTime !== undefined) tournament.startTime = startTime;
        if (!isLiveWithArena && endTime !== undefined) tournament.endTime = endTime;
        if (problemPool !== undefined) tournament.problemPool = Array.isArray(problemPool) ? problemPool : [];
        if (settings !== undefined) {
            const settingsFields = ["matchDurationSeconds", "winPoints", "drawPoints", "lossPoints", "streakThreshold", "streakMultiplier"];
            for (const field of settingsFields) {
                if (settings[field] !== undefined) tournament.settings[field] = settings[field];
            }
        }

        if (new Date(tournament.endTime) <= new Date(tournament.startTime)) {
            return res.status(400).json({ success: false, message: "endTime must be after startTime" });
        }

        await tournament.save();
        res.json({ success: true, data: tournament });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// DELETE /api/tournaments/:id — admin-only. Refuses to delete a tournament
// that's currently live with an active arena — active players would have
// their match state yanked out from under them for no reason (it'll be
// deletable again once it naturally finalizes).
exports.remove = async (req, res) => {
    try {
        const tournament = await Tournament.findById(req.params.id);
        if (!tournament) {
            return res.status(404).json({ success: false, message: "Tournament not found" });
        }

        if (tournamentStatus(tournament) === "live" && arenaService.activeArenas.has(String(tournament._id))) {
            return res.status(400).json({
                success: false,
                message: "This tournament is live with an active arena — wait for it to finish before deleting.",
            });
        }

        await Tournament.findByIdAndDelete(req.params.id);
        res.json({ success: true, message: "Tournament deleted successfully" });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// POST /api/tournaments/:slug/join — registers the caller in the live
// arena's continuous-matchmaking pool (idempotent) and immediately attempts
// to pair them. This is the REST-layer guarantee of "late join starts at
// zero" — the socket join_arena handler does the equivalent for clients
// that connect via socket first.
exports.join = async (req, res) => {
    try {
        const tournament = await Tournament.findOne({ slug: req.params.slug });

        if (!tournament) {
            return res.status(404).json({ success: false, message: "Tournament not found" });
        }

        const status = tournamentStatus(tournament);
        if (status !== "live") {
            return res.status(400).json({ success: false, message: `Tournament is ${status}, not live.` });
        }

        arenaService.getOrCreateArena(tournament);
        const participant = arenaService.joinArena(tournament._id, req.user, null);

        res.json({
            success: true,
            data: {
                tournamentId: tournament._id,
                score: participant.score,
                wins: participant.wins,
                draws: participant.draws,
                losses: participant.losses,
                winStreak: participant.winStreak,
                status: participant.status,
            },
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// GET /api/tournaments/:slug/active-matches — a spectator-facing listing of
// this tournament's currently in-progress duels, filtered from the same
// activeRooms Map battle.controller.js's getActiveBattles reads (tournament
// matches live there too, just tagged with tournamentId). Lets the arena's
// waiting-room view show "who's dueling right now" without exposing code.
exports.getActiveMatches = async (req, res) => {
    try {
        const tournament = await Tournament.findOne({ slug: req.params.slug }).select("_id");
        if (!tournament) {
            return res.status(404).json({ success: false, message: "Tournament not found" });
        }

        const activeRooms = req.app.get("activeRooms");
        const rooms = activeRooms ? Array.from(activeRooms.values()) : [];
        const tournamentId = String(tournament._id);

        const data = rooms
            .filter((room) => room.tournamentId === tournamentId)
            .map((room) => ({
                roomId: room.roomId,
                problemTitle: room.problem?.title,
                difficulty: room.problem?.difficulty,
                startTime: room.startTime,
                player1: { username: room.player1.username, rating: room.player1.rating, passedCases: room.player1.passedCases || 0 },
                player2: { username: room.player2.username, rating: room.player2.rating, passedCases: room.player2.passedCases || 0 },
            }));

        res.json({ success: true, count: data.length, data });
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
