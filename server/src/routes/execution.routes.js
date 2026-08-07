const express = require("express");

const router = express.Router();

const executionController = require("../controllers/execution.controller");
const { auth } = require("../middleware/auth.middleware");
const { executionLimiter } = require("../middleware/rateLimit.middleware");

router.post(
    "/run",
    auth,
    executionLimiter,
    executionController.runCode
);

module.exports = router;
