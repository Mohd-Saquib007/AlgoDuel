const mongoose = require("mongoose");

// Permanent record written once, when a live arena finalizes (see
// arena.service.js's finalizeArena). The live leaderboard itself lives in
// memory + Redis while the tournament is running — this is the durable
// history that survives after that ephemeral state is cleared.
const tournamentResultSchema = new mongoose.Schema(
    {
        tournament: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Tournament",
            required: true,
            index: true
        },

        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        username: {
            type: String,
            required: true
        },

        rank: {
            type: Number,
            required: true
        },

        score: {
            type: Number,
            default: 0
        },

        wins: {
            type: Number,
            default: 0
        },

        draws: {
            type: Number,
            default: 0
        },

        losses: {
            type: Number,
            default: 0
        },

        matchesPlayed: {
            type: Number,
            default: 0
        }
    },
    {
        timestamps: true
    }
);

tournamentResultSchema.index({ tournament: 1, rank: 1 });

module.exports = mongoose.model("TournamentResult", tournamentResultSchema);
