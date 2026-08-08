const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const morgan = require("morgan");
const { passport } = require("./config/passport");

const healthRoutes = require("./routes/health.routes");
const errorHandler = require("./middleware/error.middleware");
const authRoutes = require("./routes/auth.routes");
const userRoutes = require("./routes/user.routes");
const problemRoutes = require("./routes/problem.routes");
const submissionRoutes = require("./routes/submission.routes");
const testCaseRoutes = require("./routes/testcase.routes");
const executionRoutes = require("./routes/execution.routes");
const battleRoutes = require("./routes/battle.routes");
const statsRoutes = require("./routes/stats.routes");
const discussionRoutes = require("./routes/discussion.routes");
const contestRoutes = require("./routes/contest.routes");
const tournamentRoutes = require("./routes/tournament.routes");
const notificationRoutes = require("./routes/notification.routes");
const plagiarismRoutes = require("./routes/plagiarism.routes");
const adminUserRoutes = require("./routes/adminUser.routes");
const analyticsRoutes = require("./routes/analytics.routes");
const { corsOptions } = require("./config/cors");
const { apiLimiter } = require("./middleware/rateLimit.middleware");

const app = express();

app.use(helmet());

app.use(cors(corsOptions));

app.use(express.json({ limit: "100kb" }));

app.use(express.urlencoded({ extended: true, limit: "100kb" }));

app.use(cookieParser());

app.use(passport.initialize());

app.use(morgan("dev"));

app.use("/api", apiLimiter);

app.use("/api", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/problems", problemRoutes);
app.use("/api/submissions", submissionRoutes);
app.use("/api/testcases", testCaseRoutes);
app.use("/api/execution", executionRoutes);
app.use("/api/battles", battleRoutes);
app.use("/api/stats", statsRoutes);
app.use("/api/discussions", discussionRoutes);
app.use("/api/contests", contestRoutes);
app.use("/api/tournaments", tournamentRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/admin/plagiarism", plagiarismRoutes);
app.use("/api/admin/users", adminUserRoutes);
app.use("/api/admin/analytics", analyticsRoutes);

app.use(errorHandler);

module.exports = app;