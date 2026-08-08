const Submission = require("../models/submission.model");
const TestCase = require("../models/testcase.model");
const Problem = require("../models/problem.model");
const User = require("../models/user.model");
const Contest = require("../models/contest.model");
const mongoose = require("mongoose");
const { generateHarness, serializeStdin } = require("../utils/harnessGenerator");
const roomStore = require("../services/roomStore");
const { executionQueue, executionQueueEvents } = require("../queues/execution.queue");

const LANGUAGE_ALIASES = {
  "cpp": "cpp", "c++": "cpp",
  "python": "python", "py": "python", "python3": "python",
  "javascript": "javascript", "js": "javascript",
  "java": "java",
};

function normalizeLanguage(language) {
  if (!language) return "cpp";
  const key = String(language).trim().toLowerCase();
  return LANGUAGE_ALIASES[key] || key;
}

function normalizeOutput(val) {
  if (val === null || val === undefined) return "";
  let str = String(val).trim();

  if (str.startsWith('"') && str.endsWith('"') && str.length > 1) {
    str = str.slice(1, -1).trim();
  }

  if (str.toLowerCase() === "true") return "true";
  if (str.toLowerCase() === "false") return "false";

  try {
    const parsed = JSON.parse(str);
    return JSON.stringify(parsed);
  } catch (e) {
    return str.replace(/\s+/g, "").toLowerCase();
  }
}

function outputsMatch(actual, expected) {
  const normActual = normalizeOutput(actual);
  const normExpected = normalizeOutput(expected);

  if (normActual === normExpected && normActual !== "") return true;

  const cleanA = String(actual || "").replace(/[^0-9a-zA-Z-]/g, "").toLowerCase().trim();
  const cleanE = String(expected || "").replace(/[^0-9a-zA-Z-]/g, "").toLowerCase().trim();
  
  if (cleanA === cleanE && cleanA !== "") return true;

  // Handle Two Sum index pair sorting e.g. [0,1] vs [1,0]
  try {
    const arrA = JSON.parse(normActual);
    const arrE = JSON.parse(normExpected);
    if (Array.isArray(arrA) && Array.isArray(arrE) && arrA.length === arrE.length) {
      if (arrA.every((x) => typeof x === "number") && arrE.every((x) => typeof x === "number")) {
        const sortedA = arrA.slice().sort((a, b) => a - b);
        const sortedE = arrE.slice().sort((a, b) => a - b);
        if (JSON.stringify(sortedA) === JSON.stringify(sortedE)) return true;
      } else {
        // Nested arrays (subsets/permutations/combinations/k-closest-points
        // style "return in any order" problems) — a row's own internal
        // order still matters, but the ORDER OF ROWS doesn't, so compare
        // as a multiset of canonicalized rows rather than positionally.
        const canonicalRows = (arr) => arr.map((row) => JSON.stringify(row)).sort();
        if (JSON.stringify(canonicalRows(arrA)) === JSON.stringify(canonicalRows(arrE))) return true;
      }
    }
  } catch (e) {}

  return false;
}

exports.createSubmission = async (req, res) => {
  try {
    const { problemId, roomId, contestId, sourceCode } = req.body;
    const language = normalizeLanguage(req.body.language);

    if (!language || !sourceCode) {
      return res.status(400).json({ success: false, message: "Language and sourceCode are required" });
    }

    let targetProblemId = problemId;
    let problemDoc = null;

    if (!mongoose.Types.ObjectId.isValid(problemId)) {
      problemDoc = await Problem.findOne({ 
        $or: [{ slug: problemId }, { title: problemId }, { titleSlug: problemId }] 
      });
      if (!problemDoc) {
        return res.status(404).json({ success: false, message: `Problem matching slug '${problemId}' not found.` });
      }
      targetProblemId = problemDoc._id;
    } else {
      problemDoc = await Problem.findById(problemId);
    }

    if (!problemDoc) {
      return res.status(404).json({ success: false, message: "Problem document references could not be resolved." });
    }

    const testCases = await TestCase.find({ problem: targetProblemId }).sort({ order: 1 });
    if (!testCases.length) {
      return res.status(404).json({ success: false, message: "No test cases found for this problem." });
    }

    let verdict = "Accepted";
    let passedCount = 0;
    const totalCount = testCases.length;
    const hasMain = /\b(?:int|void)\s+main\s*\(/m.test(sourceCode);
    const looksLikeSolution = /class\s+Solution\b|function\s+[A-Za-z_]\w*\s*\(|def\s+[A-Za-z_]\w*\s*\(/m.test(sourceCode);
    const shouldWrap = !hasMain && !!problemDoc && (problemDoc.harnessConfig || looksLikeSolution);
    const harnessParams = problemDoc?.harnessConfig?.params || [];
    let failedDetails = null;

    // Compile ONCE and grade every test case in a single executor call —
    // the executor compiles once and runs the binary against each test's
    // stdin inside one container invocation, instead of one container +
    // one cold compile per test case (which is what made this endpoint
    // take 45-70+ seconds on multi-test problems).
    const compiledSource = shouldWrap
      ? generateHarness(language, sourceCode, problemDoc)
      : sourceCode;

    const batchPayload = testCases.map((testCase, i) => ({
      id: i,
      stdin: shouldWrap && typeof serializeStdin === "function"
        ? serializeStdin(language, testCase.input, harnessParams)
        : testCase.input,
    }));

    let batchResults = [];
    let batchSummary = null;
    let compileError = null;

    // Goes through the BullMQ queue rather than calling the executor
    // directly — a Worker with bounded concurrency (execution.worker.js)
    // is what actually runs it, so a burst of concurrent submissions gets
    // queued instead of all hitting Docker at once.
    try {
      const batchTimeout = Math.min(60000, 15000 + testCases.length * 6000);
      const job = await executionQueue.add("grade-submission", {
        language,
        sourceCode: compiledSource,
        testCases: batchPayload,
        timeoutMs: batchTimeout,
      });

      const result = await job.waitUntilFinished(executionQueueEvents, batchTimeout + 5000);
      compileError = result?.compileError || null;
      batchResults = result?.results || [];
      batchSummary = result?.summary || null;
    } catch (queueErr) {
      console.error("Execution queue job failed:", queueErr.message);
    }

    if (compileError) {
      verdict = "Compilation Error";
      failedDetails = { message: String(compileError).slice(0, 2000) };
    } else {
      for (let i = 0; i < testCases.length; i++) {
        const testCase = testCases[i];
        const result = batchResults.find((r) => String(r.id) === String(i)) || {};

        const actualOutput = String(result.output || "").trim();
        const expectedOutput = String(testCase.expectedOutput || testCase.expectedoutput || "").trim();
        const stderr = String(result.stderr || "").trim();

        if (result.status === "Time Limit Exceeded") {
          verdict = "Time Limit Exceeded";
          failedDetails = testCase.isHidden
            ? { index: i + 1, hidden: true }
            : { index: i + 1, input: testCase.input };
          break;
        }

        const isFatalStderr = stderr !== "" && (
          stderr.includes("fatal error") ||
          stderr.includes("segmentation fault") ||
          stderr.includes("Compilation Failed") ||
          stderr.includes("Error:")
        );

        if (isFatalStderr && !actualOutput) {
          verdict = "Runtime Error";
          failedDetails = testCase.isHidden
            ? { index: i + 1, hidden: true, stderr }
            : { index: i + 1, input: testCase.input, stderr };
          break;
        }

        const isMatch = outputsMatch(actualOutput, expectedOutput);

        if (isMatch) {
          passedCount++;
        } else {
          verdict = "Wrong Answer";
          // Never echo a hidden test case's input/expected output back to the
          // client — that's the whole point of marking it hidden.
          failedDetails = testCase.isHidden
            ? { index: i + 1, hidden: true }
            : { index: i + 1, input: testCase.input, actualOutput, expectedOutput };
          break;
        }
      }
    }

    // Win detection for BOTH standalone duels and Arena Tournament matches
    // goes through this same roomId path — a tournament match is just a
    // normal activeRooms entry tagged with tournamentId, so no separate
    // tournament-scoring branch is needed here. The actual win/streak
    // scoring happens in socket.service.js's settleMatch, triggered by the
    // client's "submit_success" socket emit after this request returns.
    let roomTournamentId = null;
    if (roomId && req.app.get("activeRooms")) {
      const activeRooms = req.app.get("activeRooms");
      const io = req.app.get("io");
      const room = activeRooms.get(roomId);

      if (room && io) {
        roomTournamentId = room.tournamentId || null;

        if (room.player1.userId === String(req.user?._id)) {
          room.player1.passedCases = passedCount;
        } else if (room.player2.userId === String(req.user?._id)) {
          room.player2.passedCases = passedCount;
        }

        roomStore.saveRoom(room);

        io.to(roomId).emit("opponent_progress_updated", {
          player1Passed: room.player1.passedCases,
          player2Passed: room.player2.passedCases,
          totalCount
        });
      }
    }

    // Only stamp Submission.contest if the contest genuinely covers this
    // problem and is currently live — the contestId itself comes straight
    // from client input (unlike tournamentId, which comes from a
    // server-created room object), so it needs its own validation rather
    // than being trusted outright.
    let resolvedContestId = null;
    if (contestId) {
      try {
        const contestDoc = await Contest.findById(contestId).select("startTime endTime problems");
        if (contestDoc) {
          const now = Date.now();
          const isLive = now >= new Date(contestDoc.startTime).getTime() && now <= new Date(contestDoc.endTime).getTime();
          const includesProblem = contestDoc.problems.some((p) => String(p.problem) === String(targetProblemId));
          if (isLive && includesProblem) {
            resolvedContestId = contestDoc._id;
          }
        }
      } catch (err) {
        console.error("Contest tagging validation failed:", err.message);
      }
    }

    const peakDurationMs = batchSummary?.time ? parseInt(batchSummary.time, 10) : 0;
    const peakMemoryKB = batchSummary?.memory ? Math.round(parseFloat(batchSummary.memory) * 1024) : 0;

    const submission = await Submission.create({
      user: req.user?._id || null,
      problem: targetProblemId,
      tournament: roomTournamentId,
      contest: resolvedContestId,
      language,
      sourceCode,
      verdict,
      executionTime: Number.isFinite(peakDurationMs) ? peakDurationMs : 0,
      memory: Number.isFinite(peakMemoryKB) ? peakMemoryKB : 0
    });

    if (verdict === "Accepted" && req.user?._id) {
      // problemsSolved must count UNIQUE problems, not total accepted
      // submissions — only credit it the first time this user clears this
      // problem, so resubmitting an already-solved problem doesn't inflate
      // the leaderboard's "Solved" column.
      const alreadySolved = await Submission.exists({
        user: req.user._id,
        problem: targetProblemId,
        verdict: "Accepted",
        _id: { $ne: submission._id },
      });

      if (!alreadySolved) {
        const difficultyField = (problemDoc.difficulty || "easy").toLowerCase();
        await User.findByIdAndUpdate(req.user._id, {
          $inc: { "problemsSolved": 1, [`breakdown.${difficultyField}`]: 1 },
          $push: {
            solvedProblems: {
              $each: [{
                title: problemDoc.title,
                difficulty: problemDoc.difficulty,
                language: language || "cpp",
                solvedAt: new Date()
              }],
              $position: 0
            }
          }
        });
      }
    }

    return res.status(201).json({
      success: true,
      verdict,
      passedCount,
      totalCount,
      failedTestCase: failedDetails,
      submission,
      time: batchSummary?.time || "N/A",
      memory: batchSummary?.memory || "N/A"
    });

  } catch (error) {
    console.error("Submission Engine Crash Exception:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.getUserSubmissions = async (req, res) => {
  try {
    const filter = { user: req.user?._id };
    if (req.query.problemId) {
      filter.problem = req.query.problemId;
    }

    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), 100);

    const [submissions, total] = await Promise.all([
      Submission.find(filter)
        .populate("problem", "title slug difficulty")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Submission.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      data: submissions,
      pagination: { page, limit, total, totalPages: Math.max(Math.ceil(total / limit), 1) },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/submissions/:id — a single submission's full source, for the
// diff viewer. Ownership-checked: you can only ever read your own code —
// except admins, who need to read BOTH sides of a flagged pair when
// reviewing a plagiarism report (/admin/plagiarism).
exports.getSubmissionById = async (req, res) => {
  try {
    const submission = await Submission.findById(req.params.id).populate("problem", "title slug difficulty");

    if (!submission) {
      return res.status(404).json({ success: false, message: "Submission not found" });
    }

    const isOwner = String(submission.user) === String(req.user?._id);
    const isAdmin = req.user?.role === "admin";
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ success: false, message: "Not your submission" });
    }

    return res.json({ success: true, data: submission });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};