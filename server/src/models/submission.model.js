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