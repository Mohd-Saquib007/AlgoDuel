const express = require("express");

const router = express.Router();

const problemController = require("../controllers/problem.controller");
const { auth, optionalAuth } = require("../middleware/auth.middleware");
const adminOnly = require("../middleware/admin.middleware");
const validate = require("../middleware/validate.middleware");
const { createProblemValidator, updateProblemValidator } = require("../validators/problem.validator");

router.post("/", auth, adminOnly, createProblemValidator, validate, problemController.createProblem);

router.get("/", optionalAuth, problemController.getAllProblems);

router.get("/daily", auth, problemController.getDailyProblem);

router.get("/:slug/editorial", auth, problemController.getEditorial);

router.get("/:slug", optionalAuth, problemController.getProblem);

router.put("/:id", auth, adminOnly, updateProblemValidator, validate, problemController.updateProblem);

router.delete("/:id", auth, adminOnly, problemController.deleteProblem);

module.exports = router;
