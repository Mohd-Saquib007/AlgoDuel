const express = require("express");
const router = express.Router();
const notificationController = require("../controllers/notification.controller");
const { auth } = require("../middleware/auth.middleware");

router.get("/", auth, notificationController.list);
router.put("/:id/read", auth, notificationController.markRead);
router.put("/read-all", auth, notificationController.markAllRead);

module.exports = router;
