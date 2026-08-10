const { exec } = require("child_process");
const fs = require("fs/promises");
const path = require("path");
const { v4: uuidv4 } = require("uuid");

const PER_TEST_TIMEOUT_SEC = 5;
const TIMEOUT_EXIT_CODE = 124;

const TEMP_ROOT = process.env.EXECUTOR_TEMP_DIR || path.join(__dirname, "..", "temp");

const LANGUAGE_CONFIG = {
  cpp: { fileName: "Main.cpp", compileCmd: "g++ -O2 Main.cpp -o Main.out", runCmd: "./Main.out" },
  python: { fileName: "script.py", compileCmd: null, runCmd: "python3 script.py" },
  javascript: { fileName: "script.js", compileCmd: null, runCmd: "node script.js" },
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

function killContainer(containerName) {
  exec(`docker kill ${containerName}`, () => {});
}

async function readDurationMs(filePath) {
  try {
    const raw = (await fs.readFile(filePath, "utf8")).trim();
    const ms = Number(raw);
    return Number.isFinite(ms) ? ms : null;
  } catch {
    return null;
  }
}

// Helper to enforce POSIX LF line endings
function toUnixLineEndings(str) {
  return str.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

// --- Single ad-hoc execution ("Run" button) ---
const executeInSandbox = async (language, sourceCode, stdin = "") => {
  const config = resolveLanguage(language);
  const id = uuidv4();
  const hostDir = path.join(TEMP_ROOT, id);
  const containerName = `algoduel-run-${id}`;
  await fs.mkdir(hostDir, { recursive: true });
  await fs.chmod(hostDir, 0o777);

  const codeFile = path.join(hostDir, config.fileName);
  const inputFile = path.join(hostDir, "input.txt");

  await fs.writeFile(codeFile, sourceCode, "utf8");
  await fs.writeFile(inputFile, stdin, "utf8");
  await fs.chmod(codeFile, 0o666);
  await fs.chmod(inputFile, 0o666);

  const timedRun = [
    "start=$(python3 -c 'import time; print(int(time.time() * 1000))')",
    `${config.runCmd} < input.txt`,
    "rc=$?",
    "end=$(python3 -c 'import time; print(int(time.time() * 1000))')",
    "echo $((end - start)) > time.txt",
    "exit $rc",
  ].join("; ");

  const scriptContent = toUnixLineEndings(`#!/bin/bash\n${config.compileCmd ? config.compileCmd + " && " : ""}${timedRun}\n`);
  const scriptFile = path.join(hostDir, "run_single.sh");
  await fs.writeFile(scriptFile, scriptContent, "utf8");
  await fs.chmod(scriptFile, 0o777);

  const dockerCmd = [
    ...buildDockerRunArgs(containerName, hostDir),
    `bash /sandbox/run_single.sh`,
  ].join(" ");

  return new Promise((resolve) => {
    exec(dockerCmd, { timeout: 20000, maxBuffer: 5 * 1024 * 1024 }, async (error, stdout, stderr) => {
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

// --- Batched execution (Submissions / Grading) ---
const executeBatchInSandbox = async (language, sourceCode, testCases) => {
  const config = resolveLanguage(language);
  const id = uuidv4();
  const hostDir = path.join(TEMP_ROOT, id);
  const containerName = `algoduel-batch-${id}`;
  const inputsDir = path.join(hostDir, "inputs");
  const outputsDir = path.join(hostDir, "outputs");

  await fs.mkdir(inputsDir, { recursive: true });
  await fs.mkdir(outputsDir, { recursive: true });
  await Promise.all([hostDir, inputsDir, outputsDir].map((dir) => fs.chmod(dir, 0o777)));

  const codeFile = path.join(hostDir, config.fileName);
  await fs.writeFile(codeFile, sourceCode, "utf8");
  await fs.chmod(codeFile, 0o666);

  await Promise.all(
    testCases.map(async (tc, i) => {
      const inpPath = path.join(inputsDir, `${i}.txt`);
      await fs.writeFile(inpPath, tc.stdin ?? "", "utf8");
      await fs.chmod(inpPath, 0o666);
    })
  );

  const rawDriverLines = [
    "#!/bin/bash",
    config.compileCmd ? `${config.compileCmd} > compile.log 2>&1` : null,
    config.compileCmd ? `if [ $? -ne 0 ]; then echo __COMPILE_FAILED__; exit 1; fi` : null,
    `for f in inputs/*.txt; do`,
    `  [ -e "$f" ] || continue`,
    `  base=$(basename "$f" .txt)`,
    "  start=$(python3 -c 'import time; print(int(time.time() * 1000))')",
    `  timeout ${PER_TEST_TIMEOUT_SEC}s ${config.runCmd} < "$f" > "outputs/$base.out" 2> "outputs/$base.err"`,
    `  echo $? > "outputs/$base.status"`,
    "  end=$(python3 -c 'import time; print(int(time.time() * 1000))')",
    "  echo $((end - start)) > \"outputs/$base.time\"",
    `done`,
  ].filter(Boolean).join("\n");

  const driverLines = toUnixLineEndings(rawDriverLines + "\n");

  const runShPath = path.join(hostDir, "run.sh");
  await fs.writeFile(runShPath, driverLines, "utf8");
  await fs.chmod(runShPath, 0o777);

  const dockerCmd = [
    ...buildDockerRunArgs(containerName, hostDir),
    `bash /sandbox/run.sh`,
  ].join(" ");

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
        if (!ran) status = "Runtime Error";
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