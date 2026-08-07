const mongoose = require("mongoose");

const discussionSchema = new mongoose.Schema(
    {
        problem: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Problem",
            required: true,
            index: true
        },

        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        body: {
            type: String,
            required: true,
            trim: true,
            maxlength: 4000
        },

        // Flat one-level threading (a reply points at a top-level comment)
        // is enough for a discussion tab — no need for arbitrary nesting.
        parent: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Discussion",
            default: null
        }
    },
    {
        timestamps: true
    }
);

discussionSchema.index({ problem: 1, createdAt: -1 });

module.exports = mongoose.model("Discussion", discussionSchema);
