const PlagiarismFlag = require("../models/plagiarismFlag.model");

// GET /api/admin/plagiarism — admin-only review queue, newest first.
exports.list = async (req, res) => {
    try {
        const status = req.query.status; // optional filter: pending|confirmed|dismissed
        const filter = status ? { status } : {};

        const flags = await PlagiarismFlag.find(filter)
            .sort({ createdAt: -1 })
            .limit(100)
            .populate("problem", "title slug")
            .populate("userA", "username")
            .populate("userB", "username")
            .populate("reviewedBy", "username")
            .lean();

        res.json({ success: true, data: flags });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// PUT /api/admin/plagiarism/:id — set status to confirmed/dismissed.
exports.review = async (req, res) => {
    try {
        const { status } = req.body;
        if (!["confirmed", "dismissed"].includes(status)) {
            return res.status(400).json({ success: false, message: "status must be 'confirmed' or 'dismissed'" });
        }

        const flag = await PlagiarismFlag.findByIdAndUpdate(
            req.params.id,
            { status, reviewedBy: req.user._id, reviewedAt: new Date() },
            { new: true }
        );

        if (!flag) {
            return res.status(404).json({ success: false, message: "Flag not found" });
        }

        res.json({ success: true, data: flag });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
