const mongoose = require("mongoose");

const submissionSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        problem: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Problem",
            required: true
        },

        // Set when this submission was made inside a live Arena Tournament —
        // gives a durable audit trail to replay score/streak from if the
        // in-memory/Redis arena state is ever lost (see arena.service.js).
        tournament: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Tournament",
            default: null
        },

        // Set when this submission was made inside a live Contest — lets the
        // scoreboard count only submissions actually made through the
        // contest workspace, not any Accepted submission to the same
        // problem made via regular practice mode during the time window.
        contest: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Contest",
            default: null
        },

        language: {
            type: String,
            required: true,
            enum: [
                "cpp",
                "java",
                "python",
                "javascript"
            ]
        },

        sourceCode: {
            type: String,
            required: true
        },

        verdict: {
            type: String,
            enum: [
                "Pending",
                "Accepted",
                "Wrong Answer",
                "Compilation Error",
                "Runtime Error",
                "Time Limit Exceeded",
                "Memory Limit Exceeded"
            ],
            default: "Pending"
        },

        executionTime: {
            type: Number,
            default: 0
        },

        memory: {
            type: Number,
            default: 0
        }
    },
    {
        timestamps: true
    }
);

// Powers both "my submission history for this problem" (diff viewer) and
// "did this user solve this problem" (editorial gate) lookups.
submissionSchema.index({ user: 1, problem: 1, createdAt: -1 });

module.exports = mongoose.model("Submission", submissionSchema);