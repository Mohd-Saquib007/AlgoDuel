const Problem = require("../models/problem.model");
const Submission = require("../models/submission.model");

// Create Problem
exports.createProblem = async (req, res) => {
    try {
        const problem = await Problem.create(req.body);

        res.status(201).json({
            success: true,
            data: problem
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// Get All Problems
exports.getAllProblems = async (req, res) => {
    try {
        const problems = await Problem.find()
            .select("title slug difficulty tags");

        res.json({
            success: true,
            count: problems.length,
            data: problems
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET /api/problems/daily — a deterministic "problem of the day": every user
// sees the same problem on a given UTC day, and it cycles through the full
// catalog in a stable order rather than being randomly re-picked per request.
exports.getDailyProblem = async (req, res) => {
    try {
        const total = await Problem.countDocuments();
        if (total === 0) {
            return res.status(404).json({ success: false, message: "No problems available yet." });
        }

        const dayIndex = Math.floor(Date.now() / 86400000) % total;
        const problem = await Problem.findOne()
            .select("title slug difficulty tags")
            .sort({ _id: 1 })
            .skip(dayIndex);

        res.json({ success: true, data: problem });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Get One Problem
exports.getProblem = async (req, res) => {
    try {
        const isAdmin = req.user?.role === "admin";

        const query = Problem.findOne({ slug: req.params.slug });
        // Reference solutions are for grading/admin use only — never ship
        // the answer key to a regular client alongside the problem statement.
        if (!isAdmin) {
            query.select("-referenceSolutions");
        }
        const problem = await query;

        if (!problem) {
            return res.status(404).json({
                success: false,
                message: "Problem not found"
            });
        }

        res.json({
            success: true,
            data: problem
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// GET /api/problems/:slug/editorial — reference solutions, unlocked only
// once the requesting user has an Accepted submission for this problem.
exports.getEditorial = async (req, res) => {
    try {
        const problem = await Problem.findOne({ slug: req.params.slug });
        if (!problem) {
            return res.status(404).json({ success: false, message: "Problem not found" });
        }

        const isAdmin = req.user.role === "admin";
        const hasSolved = isAdmin || !!(await Submission.exists({
            user: req.user._id,
            problem: problem._id,
            verdict: "Accepted",
        }));

        if (!hasSolved) {
            return res.status(403).json({
                success: false,
                message: "Solve this problem (get an Accepted verdict) to unlock the editorial.",
                locked: true,
            });
        }

        res.json({
            success: true,
            data: { referenceSolutions: problem.referenceSolutions || [] },
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Update Problem
exports.updateProblem = async (req, res) => {
    try {

        const problem = await Problem.findByIdAndUpdate(
            req.params.id,
            req.body,
            {
                new: true,
                runValidators: true
            }
        );

        if (!problem) {
            return res.status(404).json({
                success: false,
                message: "Problem not found"
            });
        }

        res.json({
            success: true,
            data: problem
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// Delete Problem
exports.deleteProblem = async (req, res) => {
    try {

        const problem = await Problem.findByIdAndDelete(req.params.id);

        if (!problem) {
            return res.status(404).json({
                success: false,
                message: "Problem not found"
            });
        }

        res.json({
            success: true,
            message: "Problem deleted successfully"
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};