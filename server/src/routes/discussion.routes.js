const express = require("express");
const router = express.Router();
const discussionController = require("../controllers/discussion.controller");
const { auth } = require("../middleware/auth.middleware");

router.get("/problem/:problemId", discussionController.listForProblem);
router.post("/", auth, discussionController.create);
router.delete("/:id", auth, discussionController.remove);

module.exports = router;
