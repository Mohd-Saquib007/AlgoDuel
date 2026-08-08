const express = require("express");
const router = express.Router();
const adminUserController = require("../controllers/adminUser.controller");
const { auth } = require("../middleware/auth.middleware");
const adminOnly = require("../middleware/admin.middleware");

router.get("/", auth, adminOnly, adminUserController.list);
router.put("/:id/role", auth, adminOnly, adminUserController.setRole);
router.put("/:id/ban", auth, adminOnly, adminUserController.setBanned);
router.delete("/:id", auth, adminOnly, adminUserController.deleteUser);

module.exports = router;
