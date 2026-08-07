const mongoose = require("mongoose");

const contestSchema = new mongoose.Schema(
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

        startTime: {
            type: Date,
            required: true
        },

        endTime: {
            type: Date,
            required: true
        },

        problems: [
            {
                problem: { type: mongoose.Schema.Types.ObjectId, ref: "Problem", required: true },
                order: { type: Number, default: 0 },
                _id: false
            }
        ],

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User"
        }
    },
    {
        timestamps: true
    }
);

contestSchema.index({ startTime: 1, endTime: 1 });

module.exports = mongoose.model("Contest", contestSchema);
