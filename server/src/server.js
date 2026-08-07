require("dotenv").config();
const http = require("http");
const socketio = require("socket.io");
const { createAdapter } = require("@socket.io/redis-adapter");

const dns = require("dns");
try {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
} catch (err) {
  console.warn("Failed to set DNS servers:", err.message);
}

const app = require("./app");
const connectDB = require("./config/db");
const { initSocketManager } = require("./services/socket.service");
const { corsOptions } = require("./config/cors");
const { connection: redisConnection } = require("./config/redis");
const { createExecutionWorker } = require("./workers/execution.worker");

const PORT = process.env.PORT || 5000;

// 1. Establish database connection vectors
connectDB();

// 2. Wrap Express App into a raw Node HTTP server framework
const server = http.createServer(app);

// 3. Initialize Socket.io with secure Cross-Origin Resource Sharing boundaries
// (shares the same allow-list as the REST API's CORS config, see ./config/cors)
const io = socketio(server, {
  cors: {
    ...corsOptions,
    methods: ["GET", "POST"],
  }
});

// 3b. Attach the Redis pub/sub adapter so battle events broadcast correctly
// across multiple server instances, not just within one process. Errors are
// logged rather than thrown — if Redis hiccups, Socket.IO keeps working for
// clients on the same instance, it just loses cross-instance fan-out.
const pubClient = redisConnection.duplicate();
const subClient = redisConnection.duplicate();
pubClient.on("error", (err) => console.error("[redis-adapter] pub client error:", err.message));
subClient.on("error", (err) => console.error("[redis-adapter] sub client error:", err.message));
io.adapter(createAdapter(pubClient, subClient));

// 4. Attach the isolated Multiplayer Arena matchmaking logic
initSocketManager(io, app);

// 4b. Run the code-execution queue worker in-process by default (simplest
// deployment shape). Set RUN_EXECUTION_WORKER=false and run
// `npm run worker` as a separate process/dyno once you need to scale
// execution capacity independently of the API server.
if (process.env.RUN_EXECUTION_WORKER !== "false") {
  createExecutionWorker();
}

// 5. Fire up the unified server listener
server.listen(PORT, () => {
  console.log(`🚀 Unified HTTP & WebSocket Server running on port ${PORT}`);
});