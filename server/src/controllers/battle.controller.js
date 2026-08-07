// GET /api/battles/active — a spectator-facing listing of in-progress
// matches. Deliberately excludes anything code/answer related; just enough
// to render a "watch" list.
exports.getActiveBattles = (req, res) => {
    const activeRooms = req.app.get("activeRooms");
    const rooms = activeRooms ? Array.from(activeRooms.values()) : [];

    const data = rooms.map((room) => ({
        roomId: room.roomId,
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
