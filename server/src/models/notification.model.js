const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },

        type: {
            type: String,
            enum: ["battle_result", "tournament_match_result", "tournament_ended", "discussion_reply"],
            required: true
        },

        title: {
            type: String,
            required: true
        },

        message: {
            type: String,
            default: ""
        },

        // Where clicking the notification should navigate to — kept as a
        // plain opaque path rather than structured fields, since each
        // notification type points somewhere different.
        link: {
            type: String,
            default: null
        },

        read: {
            type: Boolean,
            default: false
        }
    },
    {
        timestamps: true
    }
);

notificationSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("Notification", notificationSchema);
