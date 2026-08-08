const mongoose = require("mongoose");

const tournamentProblemSchema = new mongoose.Schema(
    {
        problem: { type: mongoose.Schema.Types.ObjectId, ref: "Problem", required: true },
        points: { type: Number, default: null }, // null => fall back to settings.pointsBase by difficulty
        order: { type: Number, default: 0 },
        unlockOffsetSeconds: { type: Number, default: 0 }, // seconds after startTime this problem becomes visible
    },
    { _id: false }
);

const tournamentSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true
        },

        slug: {
            type: String,
            required: true,
            unique: true
        },

        description: {
            type: String,
            default: ""
        },

        // Only "arena" is implemented today — the enum exists so Swiss/
        // Knockout/RoundRobin can be added later as sibling document shapes
        // (e.g. a `rounds` array) without a breaking migration.
        format: {
            type: String,
            enum: ["arena"],
            required: true,
            default: "arena"
        },

        startTime: {
            type: Date,
            required: true
        },

        endTime: {
            type: Date,
            required: true
        },

        problems: [tournamentProblemSchema],

        settings: {
            pointsBase: {
                easy: { type: Number, default: 100 },
                medium: { type: Number, default: 250 },
                hard: { type: Number, default: 500 },
            },
            streakBonusPercent: { type: Number, default: 0.10 },
            streakCap: { type: Number, default: 5 },
        },

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User"
        }
    },
    {
        timestamps: true
    }
);

tournamentSchema.index({ startTime: 1, endTime: 1 });

module.exports = mongoose.model("Tournament", tournamentSchema);
