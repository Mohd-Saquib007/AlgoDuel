const Problem = require("../models/problem.model");

async function getRandomProblem() {
    const problems = await Problem.aggregate([
        {
            $sample: {
                size: 1,
            },
        },
    ]);

    if (!problems.length) {
        throw new Error("No problems available");
    }

    const problem = problems[0];

    return {
        _id: problem._id,
        title: problem.title,
        slug: problem.slug,
        description: problem.description,
        difficulty: problem.difficulty,
        tags: problem.tags,
        constraints: problem.constraints,
        examples: problem.examples,
        starterCode: problem.starterCode,
    };
}

module.exports = {
    getRandomProblem,
};