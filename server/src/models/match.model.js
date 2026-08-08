const mongoose = require("mongoose");

const playerResultSchema = new mongoose.Schema(
    {
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        username: { type: String, required: true },
        verdict: { type: String, enum: ["Victory", "Defeat", "Draw"], required: true },
        ratingChange: { type: Number, default: 0 },
    },
    { _id: false }
);

// One document per settled duel (standalone or tournament), holding both
// players' results — read as "my battle history" via a query on players.user.
const matchSchema = new mongoose.Schema(
    {
        roomId: { type: String, required: true },
        context: { type: String, enum: ["battle", "tournament"], default: "battle" },
        tournament: { type: mongoose.Schema.Types.ObjectId, ref: "Tournament", default: null },
        problem: { type: mongoose.Schema.Types.ObjectId, ref: "Problem" },
        problemTitle: String,
        players: {
            type: [playerResultSchema],
            validate: (v) => v.length === 2,
        },
        reason: { type: String, enum: ["submit", "forfeit", "timeout"], required: true },
        duration: String,
    },
    { timestamps: true }
);

matchSchema.index({ "players.user": 1, createdAt: -1 });

module.exports = mongoose.model("Match", matchSchema);
