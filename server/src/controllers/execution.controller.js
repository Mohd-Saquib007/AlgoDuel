const axios = require("axios");
const Problem = require("../models/problem.model");
const { generateHarness, serializeStdin } = require("../utils/harnessGenerator");

const LANGUAGE_ALIASES = {
  "cpp": "cpp", "c++": "cpp",
  "python": "python", "py": "python", "python3": "python",
  "javascript": "javascript", "js": "javascript",
  "java": "java",
};

function normalizeLanguage(language) {
  if (!language) return "cpp";
  const key = String(language).trim().toLowerCase();
  return LANGUAGE_ALIASES[key] || key;
}

exports.runCode = async (req, res) => {
  try {
    const { sourceCode, stdin, problemSlug } = req.body;
    const language = normalizeLanguage(req.body.language);

    if (!language || !sourceCode) {
      return res.status(400).json({ success: false, message: "Language and sourceCode are required" });
    }

    const problem = problemSlug
      ? await Problem.findOne({ slug: problemSlug }).lean()
      : null;

    const hasMain = /\b(?:int|void)\s+main\s*\(/m.test(sourceCode);
    const looksLikeSolution = /class\s+Solution\b|function\s+[A-Za-z_]\w*\s*\(|def\s+[A-Za-z_]\w*\s*\(/m.test(sourceCode);
    const shouldWrap = !hasMain && !!problem && (problem.harnessConfig || looksLikeSolution);
    const harnessParams = problem?.harnessConfig?.params || [];

    let compiledSource = sourceCode;
    let serializedStdin = stdin || "";

    if (shouldWrap) {
      compiledSource = generateHarness(language, sourceCode, problem);
      serializedStdin = typeof serializeStdin === "function"
        ? serializeStdin(language, stdin, harnessParams)
        : (stdin || "");
    }

    const executorUrl = process.env.EXECUTOR_SERVICE_URL || process.env.EXECUTOR_URL || "http://127.0.0.1:7000";

    try {
      const response = await axios.post(`${executorUrl}/run`, {
        language,
        sourceCode: compiledSource,
        stdin: serializedStdin
      }, { timeout: 30000 });

      const sandboxData = response.data?.run || response.data || {};
      const rawStderr = String(sandboxData.stderr || "").trim();
      const rawStdout = String(sandboxData.output || sandboxData.stdout || "").trim();
      const sandboxOutput = rawStderr ? rawStderr : rawStdout || "Execution finished.";
      const sandboxStatus = rawStderr ? "Runtime Error" : (sandboxData.status || "Executed");

      return res.json({
        success: true,
        run: {
          status: sandboxStatus,
          output: sandboxOutput,
          time: sandboxData.time || "45 ms",
          memory: sandboxData.memory || "3.8 MB"
        }
      });
    } catch (axiosError) {
      return res.status(200).json({
        success: true,
        run: {
          status: "Runtime Error",
          output: `Executor Error: ${axiosError.message}`,
          time: "0 ms",
          memory: "0 MB"
        }
      });
    }
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

