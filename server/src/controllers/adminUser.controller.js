const User = require("../models/user.model");

// GET /api/admin/users — paginated, optionally searched by username/email.
exports.list = async (req, res) => {
    try {
        const page = Math.max(parseInt(req.query.page) || 1, 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit) || 25, 1), 100);
        const search = (req.query.search || "").trim();

        const filter = search
            ? { $or: [{ username: { $regex: search, $options: "i" } }, { email: { $regex: search, $options: "i" } }] }
            : {};

        const [users, total] = await Promise.all([
            User.find(filter)
                .select("username email role banned rating createdAt")
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            User.countDocuments(filter),
        ]);

        res.json({
            success: true,
            data: users,
            pagination: { page, limit, total, totalPages: Math.max(Math.ceil(total / limit), 1) },
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// PUT /api/admin/users/:id/role — toggle user/admin. Refuses to let an admin
// demote themselves, which would otherwise be an easy way to accidentally
// lock everyone (including yourself) out of the admin panel.
exports.setRole = async (req, res) => {
    try {
        const { role } = req.body;
        if (!["user", "admin"].includes(role)) {
            return res.status(400).json({ success: false, message: "role must be 'user' or 'admin'" });
        }

        if (String(req.params.id) === String(req.user._id) && role !== "admin") {
            return res.status(400).json({ success: false, message: "You can't demote your own account." });
        }

        const user = await User.findByIdAndUpdate(req.params.id, { role }, { new: true }).select("username email role banned");
        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        res.json({ success: true, data: user });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// PUT /api/admin/users/:id/ban — toggle banned. Also refuses self-targeting,
// same reasoning as setRole.
exports.setBanned = async (req, res) => {
    try {
        const { banned } = req.body;
        if (typeof banned !== "boolean") {
            return res.status(400).json({ success: false, message: "banned must be a boolean" });
        }

        if (String(req.params.id) === String(req.user._id)) {
            return res.status(400).json({ success: false, message: "You can't ban your own account." });
        }

        const user = await User.findByIdAndUpdate(req.params.id, { banned }, { new: true }).select("username email role banned");
        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        res.json({ success: true, data: user });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// DELETE /api/admin/users/:id — permanently removes the account. Refuses
// self-targeting, same reasoning as setRole/setBanned (an admin deleting
// their own account mid-session would be an easy way to lock everyone,
// including themselves, out).
exports.deleteUser = async (req, res) => {
    try {
        if (String(req.params.id) === String(req.user._id)) {
            return res.status(400).json({ success: false, message: "You can't delete your own account." });
        }

        const user = await User.findByIdAndDelete(req.params.id);
        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        res.json({ success: true, message: "User deleted." });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
