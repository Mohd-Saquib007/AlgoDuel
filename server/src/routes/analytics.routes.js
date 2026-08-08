const express = require("express");
const router = express.Router();
const analyticsController = require("../controllers/analytics.controller");
const { auth } = require("../middleware/auth.middleware");
const adminOnly = require("../middleware/admin.middleware");

router.get("/", auth, adminOnly, analyticsController.overview);

module.exports = router;
