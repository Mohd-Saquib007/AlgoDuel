const express = require("express");
const router = express.Router();
const User = require("../models/user.model");
const auth = require("../middleware/auth.middleware"); 

router.get("/profile", auth, async (req, res) => {
    try {
        const user = await User.findById(req.user.id || req.user._id).select("-password");

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User account document not found in database."
            });
        }

        res.status(200).json({
            success: true,
            user: {
                username: user.username,
                email: user.email,
                rating: user.rating || 1200,
                problemsSolved: user.problemsSolved || 0,
                breakdown: {
                    easy: user.breakdown?.easy || 0,
                    medium: user.breakdown?.medium || 0,
                    hard: user.breakdown?.hard || 0
                },
                solvedProblems: user.solvedProblems || []
            }
        });
    } catch (error) {
        console.error("Profile Fetch Error:", error.message);
        res.status(500).json({
            success: false,
            message: "Server internal profile query crash."
        });
    }
});

router.get("/leaderboard", auth, async (req, res) => {
    try {
        const page = Math.max(parseInt(req.query.page) || 1, 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), 100);
        const search = (req.query.search || "").trim();

        const filter = search
            ? { username: { $regex: search, $options: "i" } }
            : {};

        const [totalUsers, users] = await Promise.all([
            User.countDocuments(filter),
            User.find(filter)
                .select("username profilePicture rating highestRating battleWins battleLosses problemsSolved breakdown currentStreak")
                .sort({ rating: -1, problemsSolved: -1, username: 1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
        ]);

        const leaderboard = users.map((user, index) => {
            const battleWins = user.battleWins || 0;
            const battleLosses = user.battleLosses || 0;
            const totalBattles = battleWins + battleLosses;

            return {
                rank: (page - 1) * limit + index + 1,
                userId: user._id,
                username: user.username,
                profilePicture: user.profilePicture || "",
                rating: user.rating || 1200,
                highestRating: user.highestRating || user.rating || 1200,
                problemsSolved: user.problemsSolved || 0,
                battleWins,
                battleLosses,
                winRate: totalBattles > 0 ? Math.round((battleWins / totalBattles) * 100) : 0,
                currentStreak: user.currentStreak || 0,
                breakdown: {
                    easy: user.breakdown?.easy || 0,
                    medium: user.breakdown?.medium || 0,
                    hard: user.breakdown?.hard || 0,
                },
            };
        });

        // Work out the requesting user's own rank, even if they're off the current page
        const requestingUser = req.user;
        const usersAheadCount = await User.countDocuments({
            rating: { $gt: requestingUser.rating || 1200 },
        });

        const currentUserRank = {
            rank: usersAheadCount + 1,
            userId: requestingUser._id,
            username: requestingUser.username,
            profilePicture: requestingUser.profilePicture || "",
            rating: requestingUser.rating || 1200,
            problemsSolved: requestingUser.problemsSolved || 0,
            battleWins: requestingUser.battleWins || 0,
            battleLosses: requestingUser.battleLosses || 0,
        };

        res.status(200).json({
            success: true,
            leaderboard,
            currentUser: currentUserRank,
            pagination: {
                page,
                limit,
                totalUsers,
                totalPages: Math.max(Math.ceil(totalUsers / limit), 1),
            },
        });
    } catch (error) {
        console.error("Leaderboard Fetch Error:", error.message);
        res.status(500).json({
            success: false,
            message: "Server internal leaderboard query crash.",
        });
    }
});

module.exports = router;