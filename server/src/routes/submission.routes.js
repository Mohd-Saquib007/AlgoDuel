const express = require("express");
const router = express.Router();
const submissionController = require("../controllers/submission.controller");
const auth = require("../middleware/auth.middleware");
const { executionLimiter } = require("../middleware/rateLimit.middleware");

router.post("/", auth, executionLimiter, submissionController.createSubmission);
router.get("/user/me", auth, submissionController.getUserSubmissions);
router.get("/:id", auth, submissionController.getSubmissionById);

module.exports = router;
