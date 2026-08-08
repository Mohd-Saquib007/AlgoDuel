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
    // Real elapsed wall-clock time measured inside the sandbox — "N/A" (not
    // a fabricated number) when the process was killed before it could
    // report (e.g. a timeout). Memory isn't measured at all (no reliable
    // tool for it is available in the Alpine sandbox image) — always
    // honestly "N/A" rather than a made-up figure.
    time: durationMs != null ? `${durationMs} ms` : "N/A",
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

  // Submission-level runtime is the peak across every test that actually
  // reported a real duration — the standard judge convention (worst
  // observed cost, not an average or just-the-first-test number). Memory
  // isn't measured (no reliable tool for it in the Alpine sandbox image) —
  // always honestly "N/A" rather than a made-up figure.
  const measuredDurations = results.map((r) => r.durationMs).filter((v) => v != null);
  const peakDurationMs = measuredDurations.length ? Math.max(...measuredDurations) : null;

  return {
    compileError: null,
    results: results.map((r) => ({
      id: r.id,
      status: r.status,
      output: r.output,
      stderr: r.stderr,
      time: r.durationMs != null ? `${r.durationMs} ms` : "N/A",
      memory: "N/A",
    })),
    summary: {
      time: peakDurationMs != null ? `${peakDurationMs} ms` : "N/A",
      memory: "N/A",
    },
  };
};