const express = require("express");
const router = express.Router();
const tournamentController = require("../controllers/tournament.controller");
const auth = require("../middleware/auth.middleware");
const adminOnly = require("../middleware/admin.middleware");

router.get("/", tournamentController.list);
router.get("/admin/:id", auth, adminOnly, tournamentController.getById);
router.get("/:slug", tournamentController.getBySlug);
router.get("/:slug/leaderboard", tournamentController.getLeaderboard);
router.get("/:slug/active-matches", auth, tournamentController.getActiveMatches);
router.post("/:slug/join", auth, tournamentController.join);
router.post("/", auth, adminOnly, tournamentController.create);
router.put("/:id", auth, adminOnly, tournamentController.update);
router.delete("/:id", auth, adminOnly, tournamentController.remove);

module.exports = router;
