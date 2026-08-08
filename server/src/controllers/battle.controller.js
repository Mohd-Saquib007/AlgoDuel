const Match = require("../models/match.model");

// GET /api/battles/history — the requesting user's own settled-duel history,
// newest first. Each Match doc holds both players; this maps it down to
// "my" perspective (opponent, my verdict, my rating delta).
exports.getMyBattleHistory = async (req, res) => {
    try {
        const limit = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 50);
        const userId = String(req.user._id);

        const matches = await Match.find({ "players.user": req.user._id })
            .sort({ createdAt: -1 })
            .limit(limit)
            .lean();

        const data = matches.map((m) => {
            const mine = m.players.find((p) => String(p.user) === userId);
            const opponent = m.players.find((p) => String(p.user) !== userId);
            return {
                _id: m._id,
                context: m.context,
                problemTitle: m.problemTitle,
                opponent: opponent?.username || "Unknown",
                verdict: mine?.verdict || "Draw",
                ratingChange: mine?.ratingChange || 0,
                duration: m.duration,
                reason: m.reason,
                createdAt: m.createdAt,
            };
        });

        res.json({ success: true, count: data.length, data });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// GET /api/battles/active — a spectator-facing listing of in-progress
// matches. Deliberately excludes anything code/answer related; just enough
// to render a "watch" list.
exports.getActiveBattles = (req, res) => {
    const activeRooms = req.app.get("activeRooms");
    const rooms = activeRooms ? Array.from(activeRooms.values()) : [];

    const data = rooms.map((room) => ({
        roomId: room.roomId,
        tournamentId: room.tournamentId || null,
        problemTitle: room.problem?.title,
        difficulty: room.problem?.difficulty,
        startTime: room.startTime,
        player1: {
            username: room.player1.username,
            rating: room.player1.rating,
            passedCases: room.player1.passedCases || 0,
        },
        player2: {
            username: room.player2.username,
            rating: room.player2.rating,
            passedCases: room.player2.passedCases || 0,
        },
    }));

    res.json({ success: true, count: data.length, data });
};
