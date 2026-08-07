const { body } = require("express-validator");

exports.createTestCaseValidator = [

    body("problem")
        .notEmpty()
        .withMessage("problem (slug, title, or id) is required"),

    body("input")
        .exists()
        .withMessage("input is required"),

    body("expectedOutput")
        .exists()
        .withMessage("expectedOutput is required"),

    body("isHidden")
        .optional()
        .isBoolean()
        .withMessage("isHidden must be a boolean"),

    body("order")
        .optional()
        .isInt({ min: 0 })
        .withMessage("order must be a non-negative integer"),

];
