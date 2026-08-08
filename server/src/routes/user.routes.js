const express = require("express");
const router = express.Router();
const User = require("../models/user.model");
const Submission = require("../models/submission.model");
const auth = require("../middleware/auth.middleware");
const { getCachedPage1, setCachedPage1 } = require("../services/leaderboardCache");

// Computed live rather than trusting a stored snapshot — a user's rank
// shifts whenever ANYONE's rating changes, not just their own, so a stored
// value would drift stale. Cheap with the {rating:-1,...} index.
async function computeGlobalRank(rating) {
    const usersAhead = await User.countDocuments({ rating: { $gt: rating || 1200 } });
    return usersAhead + 1;
}

router.get("/profile", auth, async (req, res) => {
    try {
        const user = await User.findById(req.user.id || req.user._id).select("-password");

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User account document not found in database."
            });
        }

        const [globalRank, languageAgg] = await Promise.all([
            computeGlobalRank(user.rating),
            Submission.aggregate([
                { $match: { user: user._id } },
                { $group: { _id: "$language", count: { $sum: 1 } } },
                { $sort: { count: -1 } },
            ]),
        ]);
        const languages = languageAgg.map((l) => ({ name: l._id, count: l.count }));

        res.status(200).json({
            success: true,
            user: {
                username: user.username,
                email: user.email,
                createdAt: user.createdAt,
                rating: user.rating || 1200,
                highestRating: user.highestRating || user.rating || 1200,
                lastRatingChange: user.lastRatingChange || 0,
                globalRank,
                problemsSolved: user.problemsSolved || 0,
                battleWins: user.battleWins || 0,
                battleLosses: user.battleLosses || 0,
                currentStreak: user.currentStreak || 0,
                breakdown: {
                    easy: user.breakdown?.easy || 0,
                    medium: user.breakdown?.medium || 0,
                    hard: user.breakdown?.hard || 0
                },
                solvedProblems: user.solvedProblems || [],
                languages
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

function serializeLeaderboardUser(user, rank) {
    const battleWins = user.battleWins || 0;
    const battleLosses = user.battleLosses || 0;
    const totalBattles = battleWins + battleLosses;

    return {
        rank,
        userId: user._id,
        username: user.username,
        profilePicture: user.profilePicture || "",
        rating: user.rating || 1200,
        highestRating: user.highestRating || user.rating || 1200,
        lastRatingChange: user.lastRatingChange || 0,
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
}

const LEADERBOARD_SELECT = "username profilePicture rating highestRating lastRatingChange battleWins battleLosses problemsSolved breakdown currentStreak";

router.get("/leaderboard", auth, async (req, res) => {
    try {
        const page = Math.max(parseInt(req.query.page) || 1, 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), 100);
        const search = (req.query.search || "").trim();

        const isDefaultView = page === 1 && limit === 20 && !search;

        let leaderboard, totalUsers;

        const cached = isDefaultView ? await getCachedPage1() : null;
        if (cached) {
            ({ leaderboard, totalUsers } = cached);
        } else {
            const filter = search
                ? { username: { $regex: search, $options: "i" } }
                : {};

            const [count, users] = await Promise.all([
                User.countDocuments(filter),
                User.find(filter)
                    .select(LEADERBOARD_SELECT)
                    .sort({ rating: -1, problemsSolved: -1, username: 1 })
                    .skip((page - 1) * limit)
                    .limit(limit)
                    .lean(),
            ]);

            totalUsers = count;
            leaderboard = users.map((user, index) => serializeLeaderboardUser(user, (page - 1) * limit + index + 1));

            if (isDefaultView) {
                setCachedPage1({ leaderboard, totalUsers });
            }
        }

        // Work out the requesting user's own rank, even if they're off the current page
        // — always computed live (never cached), since it's per-user.
        const requestingUser = req.user;
        const usersAheadCount = await User.countDocuments({
            rating: { $gt: requestingUser.rating || 1200 },
        });

        const currentUserRank = {
            ...serializeLeaderboardUser(requestingUser, usersAheadCount + 1),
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