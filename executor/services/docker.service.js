const { executeInSandbox, executeBatchInSandbox } = require("../runners/docker.runner");

/**
 * Generic entry point — runs ANY supported language through the same
 * sandboxed Docker container (docker.runner.js already handles cpp,
 * python, javascript, and java internally). This is what execution
 * routes should call from now on, instead of a per-language wrapper.
 *
 * Normalizes docker.runner.js's { error, stdout, stderr, durationMs }
 * shape into the { status, output, stderr, time, memory } shape the
 * rest of the pipeline (execution.controller.js) already expects.
 */
exports.runCode = async (language, sourceCode, stdin = "") => {
  const { error, stdout, stderr, durationMs } = await executeInSandbox(language, sourceCode, stdin);

  let status = "Executed";
  let output = stdout || "";
  let stderrOutput = stderr || "";

  if (error === "Time Limit Exceeded") {
    status = "Time Limit Exceeded";
    output = stderrOutput || "Execution timed out.";
  } else if (error) {
    status = "Runtime Error";
    output = stderrOutput || error;
  }

  if (!output && stderrOutput) {
    output = stderrOutput;
  }

  return {
    status,
    output: output.trim(),
    stderr: stderrOutput.trim(),
    time: `${durationMs} ms`,
    memory: "N/A",
  };
};

// Kept for backward compatibility with any existing caller that only
// ever ran C++ through this service. New code should call runCode
// directly with language: "cpp".
exports.runCpp = async (sourceCode, stdin = "") => {
  return exports.runCode("cpp", sourceCode, stdin);
};

/**
 * Grades a submission against N test cases with a single compile + a
 * single container invocation, instead of one container+compile per test
 * case. testCases: Array<{ id, stdin }>.
 */
exports.runBatch = async (language, sourceCode, testCases) => {
  const { compileError, results } = await executeBatchInSandbox(language, sourceCode, testCases);

  if (compileError) {
    return { compileError, results: [] };
  }

  return {
    compileError: null,
    results: results.map((r) => ({
      id: r.id,
      status: r.status,
      output: r.output,
      stderr: r.stderr,
    })),
  };
};