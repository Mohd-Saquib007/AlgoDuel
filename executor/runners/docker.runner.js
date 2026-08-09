const { exec } = require("child_process");
const fs = require("fs/promises");
const path = require("path");
const { v4: uuidv4 } = require("uuid");

const PER_TEST_TIMEOUT_SEC = 5;
const TIMEOUT_EXIT_CODE = 124; // coreutils/busybox `timeout` uses this on kill

// Sandbox runs are spawned as SIBLING containers via the host's Docker
// socket (Docker-outside-of-Docker), not nested inside this process's own
// container. The `-v hostDir:/sandbox` bind mount below is resolved by the
// HOST daemon, not by this container's filesystem view — so if the
// executor itself runs in a container, hostDir must be a path that's ALSO
// valid on the host (i.e. the container's temp dir is bind-mounted from a
// host directory of the identical absolute path; see deploy/docker-compose
// and its EXECUTOR_TEMP_DIR wiring). Bare `node app.js` on a VM doesn't
// need this — the default (relative to this file) is fine there.
const TEMP_ROOT = process.env.EXECUTOR_TEMP_DIR || path.join(__dirname, "..", "temp");

const LANGUAGE_CONFIG = {
  cpp: { fileName: "Main.cpp", compileCmd: "g++ -O2 Main.cpp -o Main.out", runCmd: "./Main.out" },
  python: { fileName: "script.py", compileCmd: null, runCmd: "python3 script.py" },
  javascript: { fileName: "script.js", compileCmd: null, runCmd: "node script.js" },
  // Java requires the public class name to match the filename exactly, so
  // this only works if the generated harness's public class is literally
  // named Main (server/src/utils/harnessGenerator.js's generateJavaHarness
  // already wraps everything in `public class Main`).
  java: { fileName: "Main.java", compileCmd: "javac Main.java", runCmd: "java Main" },
};

function resolveLanguage(language) {
  const key = String(language || "").toLowerCase();
  if (key === "cpp" || key === "c++") return LANGUAGE_CONFIG.cpp;
  if (key === "python" || key === "py" || key === "python3") return LANGUAGE_CONFIG.python;
  if (key === "javascript" || key === "js") return LANGUAGE_CONFIG.javascript;
  if (key === "java") return LANGUAGE_CONFIG.java;
  throw new Error(`Unsupported language: ${language}`);
}

async function cleanup(hostDir) {
  await fs.rm(hostDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch((cleanupErr) => {
    console.error(`Failed to clean up sandbox dir ${hostDir}:`, cleanupErr);
  });
}

function buildDockerRunArgs(containerName, hostDir) {
  return [
    `docker run --rm`,
    `--name ${containerName}`,
    `--network none`,
    `--memory=128m`,
    `--cpus=0.5`,
    `--pids-limit=64`,
    `-v ${JSON.stringify(`${hostDir}:/sandbox`)}`,
    `-w /sandbox`,
    `algoduel-sandbox:latest`,
  ];
}

// A Node `exec(..., {timeout})` only SIGTERMs the `docker` CLI client — the
// container itself keeps running server-side in the Docker Engine unless we
// explicitly kill it by name. Always attempt this on a timeout; it's a
// no-op (ignored error) if the container already exited on its own.
function killContainer(containerName) {
  exec(`docker kill ${containerName}`, () => {});
}

// Reads a plain millisecond-integer file written by the sandbox's own
// `date +%s%N` before/after timing (no external tool — Alpine doesn't
// package GNU `time`, and busybox's `time` applet has no machine-readable
// output mode). Missing/unparseable file (process killed before it could
// write) resolves to null rather than throwing, so a timeout/crash still
// returns a result, just without a duration.
async function readDurationMs(filePath) {
  try {
    const raw = (await fs.readFile(filePath, "utf8")).trim();
    const ms = Number(raw);
    return Number.isFinite(ms) ? ms : null;
  } catch {
    return null;
  }
}

// --- Single ad-hoc execution (the "Run" button — one arbitrary stdin) ---
const executeInSandbox = async (language, sourceCode, stdin = "") => {
  const config = resolveLanguage(language);
  const id = uuidv4();
  const hostDir = path.join(TEMP_ROOT, id);
  const containerName = `algoduel-run-${id}`;
  await fs.mkdir(hostDir, { recursive: true });
  // The sandbox container runs as an unprivileged, non-root `sandboxuser`
  // (see Dockerfile.sandbox) but this directory is created by this process
  // (root, in the executor container) — without this, compilation fails
  // with EACCES the moment the sandbox tries to write its own output binary
  // into a directory it doesn't own. Explicit chmod, not the mkdir `mode`
  // option, because `mode` is still subject to umask and won't reliably
  // land on world-writable.
  await fs.chmod(hostDir, 0o777);

  await fs.writeFile(path.join(hostDir, config.fileName), sourceCode, "utf8");
  await fs.writeFile(path.join(hostDir, "input.txt"), stdin, "utf8");

  // Timed via bash's own $EPOCHREALTIME builtin (seconds.microseconds,
  // bash 5+) — NOT `date +%N`, which busybox's date silently ignores
  // (no nanosecond support), which would make every measurement read ~0.
  // Written to a side file (time.txt) rather than stdout, so the program's
  // own output/exit code pass through completely unchanged. `10#` forces
  // decimal parsing of the zero-padded microsecond string — without it,
  // bash's arithmetic treats a leading-zero number as octal and silently
  // computes the wrong value.
  const timedRun = [
    "start=$EPOCHREALTIME",
    `${config.runCmd} < input.txt`,
    "rc=$?",
    "end=$EPOCHREALTIME",
    'echo $(( ( (10#${end#*.} - 10#${start#*.}) + (10#${end%.*} - 10#${start%.*}) * 1000000 ) / 1000 )) > time.txt',
    "exit $rc",
  ].join("; ");
  const dockerCmd = [
    ...buildDockerRunArgs(containerName, hostDir),
    `bash -lc ${JSON.stringify(`${config.compileCmd ? config.compileCmd + " && " : ""}${timedRun}`)}`,
  ].join(" ");

  return new Promise((resolve) => {
    exec(dockerCmd, { timeout: 10000, maxBuffer: 5 * 1024 * 1024 }, async (error, stdout, stderr) => {
      const durationMs = await readDurationMs(path.join(hostDir, "time.txt"));

      if (error?.killed) killContainer(containerName);
      await cleanup(hostDir);

      if (error) {
        if (error.killed) {
          return resolve({ error: "Time Limit Exceeded", stdout: "", stderr: "Timeout", durationMs });
        }
        return resolve({ error: "Runtime/Compile Error", stdout: "", stderr: stderr || error.message, durationMs });
      }

      resolve({ error: null, stdout: stdout.trim(), stderr: stderr.trim(), durationMs });
    });
  });
};

// --- Batched execution (grading a submission against N test cases) ---
// Compiles the source ONCE, then runs it against every test case's stdin
// inside that SAME container invocation — the fix for the old approach of
// spinning up a fresh container and recompiling from cold per test case.
const executeBatchInSandbox = async (language, sourceCode, testCases) => {
  const config = resolveLanguage(language);
  const id = uuidv4();
  const hostDir = path.join(TEMP_ROOT, id);
  const containerName = `algoduel-batch-${id}`;
  const inputsDir = path.join(hostDir, "inputs");
  const outputsDir = path.join(hostDir, "outputs");

  await fs.mkdir(inputsDir, { recursive: true });
  await fs.mkdir(outputsDir, { recursive: true });
  // Same reasoning as executeInSandbox's chmod above — the sandbox's
  // non-root `sandboxuser` writes its compiled binary into hostDir and its
  // per-test stdout/stderr/status/time files into outputsDir, neither of
  // which it owns by default.
  await Promise.all([hostDir, inputsDir, outputsDir].map((dir) => fs.chmod(dir, 0o777)));

  await fs.writeFile(path.join(hostDir, config.fileName), sourceCode, "utf8");
  await Promise.all(
    testCases.map((tc, i) => fs.writeFile(path.join(inputsDir, `${i}.txt`), tc.stdin ?? "", "utf8"))
  );

  const driverLines = [
    "#!/bin/bash",
    config.compileCmd ? `${config.compileCmd} > compile.log 2>&1` : null,
    config.compileCmd ? `if [ $? -ne 0 ]; then echo __COMPILE_FAILED__; exit 1; fi` : null,
    `for f in inputs/*.txt; do`,
    `  base=$(basename "$f" .txt)`,
    // $EPOCHREALTIME (bash 5+ builtin, not `date +%N` — see the comment in
    // executeInSandbox for why) around the existing timeout-wrapped run;
    // `timeout`'s own exit code (124 on kill) is unaffected since it's
    // still the direct thing being timed.
    "  start=$EPOCHREALTIME",
    `  timeout ${PER_TEST_TIMEOUT_SEC}s ${config.runCmd} < "$f" > "outputs/$base.out" 2> "outputs/$base.err"`,
    `  echo $? > "outputs/$base.status"`,
    "  end=$EPOCHREALTIME",
    '  echo $(( ( (10#${end#*.} - 10#${start#*.}) + (10#${end%.*} - 10#${start%.*}) * 1000000 ) / 1000 )) > "outputs/$base.time"',
    `done`,
  ].filter(Boolean).join("\n");

  await fs.writeFile(path.join(hostDir, "run.sh"), driverLines, "utf8");

  const sandboxCommand =
  `${config.compileCmd ? config.compileCmd + " && " : ""}${timedRun}`;

// Prevent the outer /bin/sh from expanding Bash variables/arithmetic.
// These $ expressions must be evaluated inside the sandbox's bash.
const escapedSandboxCommand = sandboxCommand.replace(/\$/g, "\\$");

const dockerCmd = [
  ...buildDockerRunArgs(containerName, hostDir),
  `bash -lc ${JSON.stringify(escapedSandboxCommand)}`,
].join(" ");
  // Generous but bounded: compile time + per-test budget, capped so a
  // pathological batch can't hang the request thread indefinitely.
  const hardTimeoutMs = Math.min(60000, 10000 + testCases.length * (PER_TEST_TIMEOUT_SEC * 1000 + 500));

  const { stdout: containerStdout } = await new Promise((resolve) => {
    exec(dockerCmd, { timeout: hardTimeoutMs, maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error?.killed) killContainer(containerName);
      resolve({ error, stdout: stdout || "", stderr: stderr || "" });
    });
  });

  let compileError = null;
  if (containerStdout.includes("__COMPILE_FAILED__")) {
    compileError = await fs.readFile(path.join(hostDir, "compile.log"), "utf8").catch(() => "Compilation failed.");
  }

  let results = [];
  if (!compileError) {
    results = await Promise.all(
      testCases.map(async (tc, i) => {
        const [stdout, stderr, statusRaw, durationMs] = await Promise.all([
          fs.readFile(path.join(outputsDir, `${i}.out`), "utf8").catch(() => ""),
          fs.readFile(path.join(outputsDir, `${i}.err`), "utf8").catch(() => ""),
          fs.readFile(path.join(outputsDir, `${i}.status`), "utf8").catch(() => ""),
          readDurationMs(path.join(outputsDir, `${i}.time`)),
        ]);

        const exitCode = parseInt(statusRaw.trim(), 10);
        const timedOut = exitCode === TIMEOUT_EXIT_CODE;
        const ran = !Number.isNaN(exitCode);

        let status = "Executed";
        if (!ran) status = "Runtime Error"; // container-level timeout hit before this test even ran
        else if (timedOut) status = "Time Limit Exceeded";
        else if (exitCode !== 0) status = "Runtime Error";

        return {
          id: tc.id ?? i,
          status,
          output: stdout.trim(),
          stderr: stderr.trim(),
          durationMs,
        };
      })
    );
  }

  await cleanup(hostDir);

  return { compileError, results };
};

module.exports = { executeInSandbox, executeBatchInSandbox };
