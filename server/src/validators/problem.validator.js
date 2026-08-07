const { body } = require("express-validator");

exports.createProblemValidator = [

    body("title")
        .notEmpty()
        .withMessage("Title is required")
        .trim(),

    body("slug")
        .notEmpty()
        .withMessage("Slug is required")
        .matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
        .withMessage("Slug must be lowercase, alphanumeric, hyphen-separated"),

    body("statement")
        .notEmpty()
        .withMessage("Statement is required"),

    body("difficulty")
        .isIn(["Easy", "Medium", "Hard"])
        .withMessage("Difficulty must be Easy, Medium, or Hard"),

    body("tags")
        .optional()
        .isArray()
        .withMessage("Tags must be an array"),

    body("examples")
        .optional()
        .isArray()
        .withMessage("Examples must be an array"),

    body("starterCode")
        .optional()
        .isArray()
        .withMessage("starterCode must be an array"),

    body("referenceSolutions")
        .optional()
        .isArray()
        .withMessage("referenceSolutions must be an array"),

];

exports.updateProblemValidator = [

    body("title").optional().notEmpty().trim(),
    body("slug").optional().matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    body("statement").optional().notEmpty(),
    body("difficulty").optional().isIn(["Easy", "Medium", "Hard"]),
    body("tags").optional().isArray(),
    body("examples").optional().isArray(),
    body("starterCode").optional().isArray(),
    body("referenceSolutions").optional().isArray(),

];
