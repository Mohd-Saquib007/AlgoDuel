const express = require("express");
const router = express.Router();
const contestController = require("../controllers/contest.controller");
const { auth } = require("../middleware/auth.middleware");
const adminOnly = require("../middleware/admin.middleware");

router.get("/", contestController.list);
router.get("/:slug", contestController.getBySlug);
router.get("/:slug/scoreboard", contestController.getScoreboard);
router.post("/", auth, adminOnly, contestController.create);

module.exports = router;
