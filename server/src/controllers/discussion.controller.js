const mongoose = require("mongoose");
const Discussion = require("../models/discussion.model");
const Problem = require("../models/problem.model");
const { notifyUser } = require("../services/notification.service");

async function resolveProblem(problemId) {
    if (mongoose.Types.ObjectId.isValid(problemId)) {
        const byId = await Problem.findById(problemId);
        if (byId) return byId;
    }
    return Problem.findOne({ slug: problemId });
}

exports.listForProblem = async (req, res) => {
    try {
        const { problemId } = req.params;

        const problem = await resolveProblem(problemId);
        if (!problem) {
            return res.status(404).json({ success: false, message: "Problem not found" });
        }

        const discussions = await Discussion.find({ problem: problem._id })
            .populate("user", "username profilePicture")
            .sort({ createdAt: 1 })
            .lean();

        res.json({ success: true, data: discussions });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.create = async (req, res) => {
    try {
        const { problem: problemId, body, parent } = req.body;

        if (!problemId || !body || !body.trim()) {
            return res.status(400).json({ success: false, message: "problem and body are required" });
        }

        const problem = await resolveProblem(problemId);
        if (!problem) {
            return res.status(404).json({ success: false, message: "Problem not found" });
        }

        if (parent) {
            const parentDoc = await Discussion.findById(parent);
            if (!parentDoc || String(parentDoc.problem) !== String(problem._id)) {
                return res.status(400).json({ success: false, message: "Invalid parent comment" });
            }
        }

        const discussion = await Discussion.create({
            problem: problem._id,
            user: req.user._id,
            body: body.trim(),
            parent: parent || null,
        });

        const populated = await discussion.populate("user", "username profilePicture");

        if (parent) {
            const parentDoc = await Discussion.findById(parent).select("user");
            if (parentDoc && String(parentDoc.user) !== String(req.user._id)) {
                notifyUser(req.app.get("io"), parentDoc.user, {
                    type: "discussion_reply",
                    title: `${req.user.username} replied to your comment`,
                    message: body.trim().slice(0, 140),
                    link: `/problems/${problem.slug}`,
                });
            }
        }

        res.status(201).json({ success: true, data: populated });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.remove = async (req, res) => {
    try {
        const discussion = await Discussion.findById(req.params.id);
        if (!discussion) {
            return res.status(404).json({ success: false, message: "Comment not found" });
        }

        const isOwner = String(discussion.user) === String(req.user._id);
        const isAdmin = req.user.role === "admin";
        if (!isOwner && !isAdmin) {
            return res.status(403).json({ success: false, message: "Not your comment" });
        }

        await Discussion.deleteOne({ _id: discussion._id });
        // Orphaned replies stay (their parent id just won't resolve) — acceptable
        // for a lightweight discussion tab, avoids a cascading-delete query.

        res.json({ success: true, message: "Comment deleted" });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
