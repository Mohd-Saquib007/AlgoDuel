// Standalone entrypoint for running the execution worker as its own
// process/dyno, separate from the API server (`npm run worker`). Only
// needed once execution load is large enough to want to scale it
// independently — by default server.js already runs a worker in-process.
require("dotenv").config();
const { createExecutionWorker } = require("./workers/execution.worker");

createExecutionWorker();
