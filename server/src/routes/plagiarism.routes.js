const express = require("express");
const router = express.Router();
const plagiarismController = require("../controllers/plagiarism.controller");
const { auth } = require("../middleware/auth.middleware");
const adminOnly = require("../middleware/admin.middleware");

router.get("/", auth, adminOnly, plagiarismController.list);
router.put("/:id", auth, adminOnly, plagiarismController.review);

module.exports = router;
