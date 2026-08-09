const Redis = require("ioredis");

const connection = new Redis({
  host: process.env.REDIS_HOST || "127.0.0.1",
  port: process.env.REDIS_PORT || 6379,
  // Only set when present — an empty/undefined password field makes ioredis
  // send an AUTH command with no credentials, which a real unauthenticated
  // local Redis (the default dev setup) rejects.
  password: process.env.REDIS_PASSWORD || undefined,
  maxRetriesPerRequest: null,
});

module.exports = { connection };