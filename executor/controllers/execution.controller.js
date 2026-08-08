const dockerService = require("../services/docker.service");

// Every language your harness generator and Dockerfile.sandbox support.
// This is the ONLY place that should gate which languages are accepted —
// docker.service.js and docker.runner.js already know how to run all of
// them, they just weren't being reached before.
const SUPPORTED_LANGUAGES = new Set([
  "cpp", "c++",
  "python", "py", "python3",
  "javascript", "js",
  "java",
]);

exports.run = async (req, res) => {
  try {
    const { language, sourceCode, stdin } = req.body;

    if (!language || typeof sourceCode !== "string") {
      return res.status(400).json({
        success: false,
        message: "language and sourceCode are required",
      });
    }

    if (!SUPPORTED_LANGUAGES.has(language.toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: `Unsupported language: ${language}`,
      });
    }

    const result = await dockerService.runCode(language, sourceCode, stdin || "");

    return res.json({
      success: true,
      run: {
        status: result.status,
        output: result.output,
        stderr: result.stderr,
        time: result.time,
        memory: result.memory,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// POST /run/batch — grade one submission against N test cases in a single
// compile + single container invocation (see docker.runner.js).
exports.runBatch = async (req, res) => {
  try {
    const { language, sourceCode, testCases } = req.body;

    if (!language || typeof sourceCode !== "string") {
      return res.status(400).json({ success: false, message: "language and sourceCode are required" });
    }

    if (!SUPPORTED_LANGUAGES.has(language.toLowerCase())) {
      return res.status(400).json({ success: false, message: `Unsupported language: ${language}` });
    }

    if (!Array.isArray(testCases) || testCases.length === 0) {
      return res.status(400).json({ success: false, message: "testCases must be a non-empty array" });
    }

    const { compileError, results, summary } = await dockerService.runBatch(language, sourceCode, testCases);

    return res.json({ success: true, compileError, results, summary });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};