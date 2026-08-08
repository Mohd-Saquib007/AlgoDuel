const express = require("express");
const router = express.Router();
const contestController = require("../controllers/contest.controller");
const { auth } = require("../middleware/auth.middleware");
const adminOnly = require("../middleware/admin.middleware");

router.get("/", contestController.list);
router.get("/admin/:id", auth, adminOnly, contestController.getById);
router.get("/:slug", contestController.getBySlug);
router.get("/:slug/scoreboard", contestController.getScoreboard);
router.post("/", auth, adminOnly, contestController.create);
router.put("/:id", auth, adminOnly, contestController.update);
router.delete("/:id", auth, adminOnly, contestController.remove);

module.exports = router;
