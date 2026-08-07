const { Worker } = require("bullmq");
const axios = require("axios");
const { connection } = require("../config/redis");

const EXECUTOR_URL = process.env.EXECUTOR_SERVICE_URL || process.env.EXECUTOR_URL || "http://127.0.0.1:7000";
const CONCURRENCY = parseInt(process.env.EXECUTION_WORKER_CONCURRENCY || "4", 10);

// Consumes the "code-execution" queue and actually calls the executor
// service. Bounding this with `concurrency` is the whole point — it's the
// admission control that keeps a burst of concurrent submissions from
// overwhelming the Docker host, instead of every request handler firing off
// its own unbounded docker run.
function createExecutionWorker() {
  const worker = new Worker(
    "code-execution",
    async (job) => {
      const { language, sourceCode, testCases, timeoutMs } = job.data;

      const response = await axios.post(
        `${EXECUTOR_URL}/run/batch`,
        { language, sourceCode, testCases },
        { timeout: timeoutMs || 30000 }
      );

      return response.data;
    },
    { connection, concurrency: CONCURRENCY }
  );

  worker.on("failed", (job, err) => {
    console.error(`[execution.worker] Job ${job?.id} failed:`, err.message);
  });

  console.log(`[execution.worker] Started with concurrency=${CONCURRENCY}, executor=${EXECUTOR_URL}`);
  return worker;
}

module.exports = { createExecutionWorker };
