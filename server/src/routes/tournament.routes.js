const express = require("express");
const router = express.Router();
const tournamentController = require("../controllers/tournament.controller");
const auth = require("../middleware/auth.middleware");
const adminOnly = require("../middleware/admin.middleware");

router.get("/", tournamentController.list);
router.get("/:slug", tournamentController.getBySlug);
router.get("/:slug/leaderboard", tournamentController.getLeaderboard);
router.post("/:slug/join", auth, tournamentController.join);
router.post("/", auth, adminOnly, tournamentController.create);

module.exports = router;
