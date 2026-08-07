const { Queue, QueueEvents } = require("bullmq");
const { connection } = require("../config/redis");

const executionQueue = new Queue("code-execution", {
  connection,
  defaultJobOptions: { attempts: 2, removeOnComplete: true, removeOnFail: true }
});

// Lets a request handler `await job.waitUntilFinished(executionQueueEvents)`
// — needed because BullMQ resolves job completion over pub/sub, not by
// polling the job object.
const executionQueueEvents = new QueueEvents("code-execution", { connection });

module.exports = { executionQueue, executionQueueEvents };
