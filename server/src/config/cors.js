// Single source of truth for allowed origins, shared by the Express CORS
// middleware (app.js) and the Socket.IO CORS config (server.js) — these used
// to be two separately hardcoded "http://localhost:5173" strings.
const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

const corsOptions = {
    origin(origin, callback) {
        // Allow non-browser requests (curl, server-to-server, mobile) with no Origin header.
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
};

module.exports = { allowedOrigins, corsOptions };
