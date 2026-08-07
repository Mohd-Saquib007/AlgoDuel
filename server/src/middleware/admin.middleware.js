// Must run after auth middleware — relies on req.user being populated.
module.exports = function adminOnly(req, res, next) {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Authorization token missing"
        });
    }

    if (req.user.role !== "admin") {
        return res.status(403).json({
            success: false,
            message: "Admin access required"
        });
    }

    next();
};
