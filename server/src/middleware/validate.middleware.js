const { validationResult } = require("express-validator");

// Drop this after an express-validator chain: [...validators, validate, controllerFn]
module.exports = function validate(req, res, next) {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            errors: errors.array()
        });
    }

    next();
};
