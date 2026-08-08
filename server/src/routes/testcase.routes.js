const express = require("express");
const router = express.Router();
const controller = require("../controllers/testcase.controller");
const { auth } = require("../middleware/auth.middleware");
const adminOnly = require("../middleware/admin.middleware");
const validate = require("../middleware/validate.middleware");
const { createTestCaseValidator } = require("../validators/testcase.validator");

// Test case management (including hidden test content) is an admin-only
// surface — regular users never need to read this endpoint directly, the
// judge reads test cases straight from the DB during grading.
router.post("/", auth, adminOnly, createTestCaseValidator, validate, controller.createTestCase);
router.get("/problem/:problemId", auth, adminOnly, controller.getProblemTestCases);
router.put("/:id", auth, adminOnly, controller.updateTestCase);
router.delete("/:id", auth, adminOnly, controller.deleteTestCase);

module.exports = router;
