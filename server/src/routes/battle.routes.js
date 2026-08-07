const express = require("express");
const router = express.Router();
const battleController = require("../controllers/battle.controller");
const { auth } = require("../middleware/auth.middleware");

router.get("/active", auth, battleController.getActiveBattles);

module.exports = router;
