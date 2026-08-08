const mongoose = require("mongoose");

// Written whenever checkPlagiarism (server/src/utils/plagiarism.js) flags a
// pair of submissions from the same match — a human-review queue, not an
// auto-penalty system. Nothing here changes anyone's rating/standing on its
// own; an admin reviews it via /admin/plagiarism and marks it confirmed or
// dismissed.
const plagiarismFlagSchema = new mongoose.Schema(
    {
        problem: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Problem",
            required: true
        },

        submissionA: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Submission",
            required: true
        },

        submissionB: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Submission",
            required: true
        },

        userA: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        userB: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        similarity: {
            type: Number,
            required: true
        },

        context: {
            type: String,
            enum: ["battle", "tournament"],
            required: true
        },

        roomId: {
            type: String,
            default: null
        },

        status: {
            type: String,
            enum: ["pending", "confirmed", "dismissed"],
            default: "pending"
        },

        reviewedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        reviewedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true
    }
);

plagiarismFlagSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model("PlagiarismFlag", plagiarismFlagSchema);
