const mongoose = require("mongoose");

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
        // without a breaking migration.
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

        // Optional restriction on which problems a tournament match can be
        // drawn from. Empty = sample from every Problem in the DB, mirroring
        // the open 1v1 queue's Problem.aggregate([{$sample:{size:1}}]).
        problemPool: [{ type: mongoose.Schema.Types.ObjectId, ref: "Problem" }],

        settings: {
            matchDurationSeconds: { type: Number, default: 300 },
            winPoints: { type: Number, default: 2 },
            drawPoints: { type: Number, default: 1 },
            lossPoints: { type: Number, default: 0 },
            streakThreshold: { type: Number, default: 3 }, // from this many consecutive wins onward, points double
            streakMultiplier: { type: Number, default: 2 },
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
