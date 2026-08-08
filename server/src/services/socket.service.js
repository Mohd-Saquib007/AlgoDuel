const Problem = require("../models/problem.model");
const User = require("../models/user.model");
const Submission = require("../models/submission.model");
const Tournament = require("../models/tournament.model");
const { calculateEloRatings } = require("../utils/elo");
const { checkPlagiarism } = require("../utils/plagiarism");
const socketAuthMiddleware = require("../middleware/socketAuth.middleware");
const roomStore = require("./roomStore");
const { invalidatePage1 } = require("./leaderboardCache");
const arenaStore = require("./arenaStore");
const arenaService = require("./arena.service");

const MATCH_DURATION_SECONDS = 900;
const DISCONNECT_GRACE_MS = 45 * 1000;
const DRAW_RATING_PENALTY = 5;

let matchmakingQueue = [];
const activeRooms = new Map();

// Simple per-user token-bucket rate limit for the socket events that are
// expensive or security-sensitive (queue spam, rapid-fire submissions).
const rateLimitState = new Map();
function isRateLimited(userId, limit = 8, windowMs = 10000) {
  const now = Date.now();
  const entry = rateLimitState.get(userId);
  if (!entry || now - entry.windowStart > windowMs) {
    rateLimitState.set(userId, { count: 1, windowStart: now });
    return false;
  }
  entry.count++;
  return entry.count > limit;
}

// Resolve which side of a room a given authenticated userId is on. Every
// handler uses this instead of trusting a client-supplied userId field.
function getPlayers(room, userId) {
  const p1Id = String(room.player1.userId);
  const p2Id = String(room.player2.userId);
  if (userId === p1Id) return { self: room.player1, opponent: room.player2 };
  if (userId === p2Id) return { self: room.player2, opponent: room.player1 };
  return null;
}

function clearDisconnectGrace(player) {
  if (player?.disconnectTimer) {
    clearTimeout(player.disconnectTimer);
    player.disconnectTimer = null;
  }
}

function clearRoomTimers(room) {
  if (room.timeoutHandle) clearTimeout(room.timeoutHandle);
  clearDisconnectGrace(room.player1);
  clearDisconnectGrace(room.player2);
}

function formatDuration(startTime) {
  const durationMs = Date.now() - startTime;
  const minutes = Math.floor(durationMs / 60000);
  const seconds = Math.floor((durationMs % 60000) / 1000);
  return `${minutes}m ${seconds}s`;
}

async function runPlagiarismCheck(room, winner, loser) {
  try {
    const problemId = room.problem?._id;
    if (!problemId) return;

    const [winnerSub, loserSub] = await Promise.all([
      Submission.findOne({ user: winner.userId, problem: problemId }).sort({ createdAt: -1 }),
      Submission.findOne({ user: loser.userId, problem: problemId }).sort({ createdAt: -1 }),
    ]);
    if (!winnerSub || !loserSub) return;

    const { similarity, flagged } = checkPlagiarism(winnerSub.sourceCode, loserSub.sourceCode);
    if (flagged) {
      console.warn(
        `[ANTI-CHEAT] Possible plagiarism in room ${room.roomId}: ` +
        `${winner.username} vs ${loser.username} (similarity=${similarity.toFixed(2)})`
      );
    }
  } catch (err) {
    console.error("Plagiarism check failed:", err.message);
  }
}

async function settleMatch(io, roomId, room, { winner, loser, reason, runtime, memory }) {
  if (!activeRooms.has(roomId)) return; // already settled — guards double-fire races
  activeRooms.delete(roomId);
  clearRoomTimers(room);
  roomStore.deleteRoom(roomId);

  let ratingChange = 18; // sane fallback if the DB update below fails
  let winnerNewRating = winner.rating || 1200;
  let loserNewRating = loser.rating || 1200;

  try {
    const [winnerDoc, loserDoc] = await Promise.all([
      User.findById(winner.userId),
      User.findById(loser.userId),
    ]);

    if (winnerDoc && loserDoc) {
      const winnerBattlesPlayed = (winnerDoc.battleWins || 0) + (winnerDoc.battleLosses || 0);

      const eloResult = calculateEloRatings(
        winnerDoc.rating || 1200,
        loserDoc.rating || 1200,
        { winnerBattlesPlayed }
      );

      ratingChange = eloResult.ratingChange;
      winnerNewRating = eloResult.winnerNewRating;
      loserNewRating = eloResult.loserNewRating;

      winnerDoc.rating = winnerNewRating;
      winnerDoc.highestRating = Math.max(winnerDoc.highestRating || 0, winnerNewRating);
      winnerDoc.battleWins = (winnerDoc.battleWins || 0) + 1;
      winnerDoc.currentStreak = (winnerDoc.currentStreak || 0) + 1;
      winnerDoc.lastRatingChange = ratingChange;

      loserDoc.rating = loserNewRating;
      loserDoc.battleLosses = (loserDoc.battleLosses || 0) + 1;
      loserDoc.currentStreak = 0;
      loserDoc.lastRatingChange = -ratingChange;

      await Promise.all([winnerDoc.save(), loserDoc.save()]);
      invalidatePage1();
    } else {
      console.warn(`Could not load both players for Elo update (room ${roomId})`);
    }
  } catch (err) {
    console.error("Elo rating update failed:", err.message);
  }

  const matchEndPayload = {
    roomId,
    winnerId: winner.userId,
    winnerName: winner.username,
    loserId: loser.userId,
    loserName: loser.username,
    runtime: runtime || (reason === "submit" ? "97 ms" : "N/A"),
    memory: memory || (reason === "submit" ? "15.2 MB" : "N/A"),
    duration: formatDuration(room.startTime),
    ratingChange,
    winnerNewRating,
    loserNewRating,
    reason,
  };

  io.to(roomId).emit("match_ended", matchEndPayload);
  console.log(`[BATTLE] Room '${roomId}' settled (${reason}). Winner: ${winner.username}`);

  if (reason === "submit") {
    runPlagiarismCheck(room, winner, loser);
  }
}

async function settleDraw(io, roomId) {
  const room = activeRooms.get(roomId);
  if (!room) return;
  activeRooms.delete(roomId);
  clearRoomTimers(room);
  roomStore.deleteRoom(roomId);

  try {
    const [p1Doc, p2Doc] = await Promise.all([
      User.findById(room.player1.userId),
      User.findById(room.player2.userId),
    ]);
    if (p1Doc && p2Doc) {
      p1Doc.rating = Math.max(0, (p1Doc.rating || 1200) - DRAW_RATING_PENALTY);
      p2Doc.rating = Math.max(0, (p2Doc.rating || 1200) - DRAW_RATING_PENALTY);
      p1Doc.currentStreak = 0;
      p2Doc.currentStreak = 0;
      p1Doc.lastRatingChange = -DRAW_RATING_PENALTY;
      p2Doc.lastRatingChange = -DRAW_RATING_PENALTY;
      await Promise.all([p1Doc.save(), p2Doc.save()]);
      invalidatePage1();
    }
  } catch (err) {
    console.error("Draw settlement rating update failed:", err.message);
  }

  io.to(roomId).emit("match_ended", {
    roomId,
    verdict: "Draw",
    winnerId: null,
    duration: formatDuration(room.startTime),
    ratingChange: DRAW_RATING_PENALTY,
    reason: "timeout",
  });
  console.log(`[BATTLE] Room '${roomId}' timed out — settled as a draw.`);
}

function scheduleTimeoutSweep(io, roomId, delayMs) {
  const room = activeRooms.get(roomId);
  if (!room) return;
  room.timeoutHandle = setTimeout(() => settleDraw(io, roomId), delayMs);
}

const initSocketManager = (io, app) => {
  app.set("activeRooms", activeRooms);
  app.set("io", io);

  io.use(socketAuthMiddleware);

  // Rehydrate any rooms that were mid-match when the process last exited.
  roomStore.loadAllRooms().then((rooms) => {
    const now = Date.now();
    for (const room of rooms) {
      activeRooms.set(room.roomId, room);
      const remainingMs = MATCH_DURATION_SECONDS * 1000 - (now - room.startTime);
      if (remainingMs <= 0) {
        settleDraw(io, room.roomId);
      } else {
        scheduleTimeoutSweep(io, room.roomId, remainingMs);
      }
    }
    if (rooms.length) {
      console.log(`[BATTLE] Rehydrated ${rooms.length} in-flight room(s) from Redis`);
    }
  });

  // Rehydrate any Arena Tournaments that were live when the process last
  // exited — hydrateArena reschedules each arena's end-sweep (or finalizes
  // it immediately if the window already closed while the server was down).
  arenaStore.loadAllArenas().then((arenas) => {
    for (const arena of arenas) {
      arenaService.hydrateArena(arena);
    }
    if (arenas.length) {
      console.log(`[ARENA] Rehydrated ${arenas.length} in-flight tournament(s) from Redis`);
    }
  });

  io.on("connection", (socket) => {
    const authedUser = socket.data.user;
    const authedUserId = String(authedUser._id);

    // --- REJOIN AN ACTIVE ROOM ON RELOAD/RECONNECT ---
    socket.on("reconnect_to_room", ({ roomId }) => {
      const room = activeRooms.get(roomId);
      if (!room) return socket.emit("room_sync_error", { message: "Room not found" });

      const players = getPlayers(room, authedUserId);
      if (!players) return; // not a participant in this room — ignore silently

      socket.join(roomId);
      clearDisconnectGrace(players.self);

      const elapsedSeconds = Math.floor((Date.now() - room.startTime) / 1000);
      socket.emit("room_sync", {
        timeLeft: Math.max(0, MATCH_DURATION_SECONDS - elapsedSeconds),
        player1Passed: room.player1.passedCases || 0,
        player2Passed: room.player2.passedCases || 0,
      });
    });

    // --- WATCH AN ACTIVE MATCH READ-ONLY ---
    socket.on("spectate_room", ({ roomId }) => {
      const room = activeRooms.get(roomId);
      if (!room) return socket.emit("spectate_error", { message: "Room not found or already ended" });

      socket.join(roomId);
      const elapsedSeconds = Math.floor((Date.now() - room.startTime) / 1000);
      socket.emit("room_sync", {
        timeLeft: Math.max(0, MATCH_DURATION_SECONDS - elapsedSeconds),
        player1Passed: room.player1.passedCases || 0,
        player2Passed: room.player2.passedCases || 0,
        player1: room.player1,
        player2: room.player2,
        problem: room.problem,
      });
    });

    // --- JOIN A LIVE ARENA TOURNAMENT ROOM ---
    socket.on("join_arena", async ({ tournamentId }) => {
      if (!tournamentId) return;

      try {
        // Mirrors tournament.controller.js's REST join handler — the arena
        // may not have been created in memory yet (e.g. this is the first
        // person to open the arena page for this tournament), so hydrate it
        // from Mongo rather than assuming activeArenas already has it.
        let arena = arenaService.activeArenas.get(String(tournamentId));
        if (!arena) {
          const tournamentDoc = await Tournament.findById(tournamentId)
            .populate("problems.problem", "difficulty");
          arena = tournamentDoc ? arenaService.getOrCreateArena(tournamentDoc) : null;
        }

        if (!arena) return socket.emit("arena_sync_error", { message: "Tournament not live" });

        socket.join(`arena_${tournamentId}`);
        arenaService.joinArena(tournamentId, authedUser);

        socket.emit("arena_sync", arenaService.getLeaderboardSnapshot(tournamentId, { limit: 20 }));
      } catch (err) {
        console.error("[ARENA] join_arena failed:", err.message);
        socket.emit("arena_sync_error", { message: "Failed to join tournament" });
      }
    });

    socket.on("leave_arena", ({ tournamentId }) => {
      if (!tournamentId) return;
      socket.leave(`arena_${tournamentId}`);
    });

    // --- ENQUEUE USER INTO MATCHMAKING POOL ---
    socket.on("join_queue", async () => {
      if (isRateLimited(authedUserId, 5, 10000)) return;

      matchmakingQueue = matchmakingQueue.filter(
        (p) => p.socketId !== socket.id && p.userId !== authedUserId
      );

      matchmakingQueue.push({
        socketId: socket.id,
        userId: authedUserId,
        username: authedUser.username,
        rating: authedUser.rating || 1200,
        joinedAt: Date.now(),
      });

      console.log(`[QUEUE] Enqueued: ${authedUser.username} (${authedUserId}). Queue Size: ${matchmakingQueue.length}`);
      await checkAndMatchPlayers(io);
    });

    // --- DEQUEUE / CANCEL TRACKER ---
    socket.on("leave_queue", () => {
      matchmakingQueue = matchmakingQueue.filter(
        (p) => p.socketId !== socket.id && p.userId !== authedUserId
      );
    });

    // --- SURRENDER / FORFEIT MATCH HANDLER ---
    socket.on("forfeit_match", ({ roomId }) => {
      const room = activeRooms.get(roomId);
      if (!room) return;

      const players = getPlayers(room, authedUserId);
      if (!players) return;

      settleMatch(io, roomId, room, {
        winner: players.opponent,
        loser: players.self,
        reason: "forfeit",
      });
    });

    // --- WIN INTERCEPTION LAYER (triggered after a server-verified Accepted submission) ---
    socket.on("submit_success", async ({ roomId, runtime, memory }) => {
      if (isRateLimited(authedUserId, 10, 10000)) return;

      const room = activeRooms.get(roomId);
      if (!room) return;

      const players = getPlayers(room, authedUserId);
      if (!players) {
        console.warn(`Submission from unauthorized user context: ${authedUserId}`);
        return;
      }

      await settleMatch(io, roomId, room, {
        winner: players.self,
        loser: players.opponent,
        reason: "submit",
        runtime,
        memory,
      });
    });

    socket.on("disconnect", () => {
      matchmakingQueue = matchmakingQueue.filter((p) => p.socketId !== socket.id);

      // If this user was mid-battle, give them a grace period to reconnect
      // before auto-forfeiting on their behalf.
      for (const [roomId, room] of activeRooms.entries()) {
        const players = getPlayers(room, authedUserId);
        if (!players || players.self.disconnectTimer) continue;

        players.self.disconnectTimer = setTimeout(() => {
          const stillRoom = activeRooms.get(roomId);
          if (!stillRoom) return;
          const stillPlayers = getPlayers(stillRoom, authedUserId);
          if (!stillPlayers) return;

          settleMatch(io, roomId, stillRoom, {
            winner: stillPlayers.opponent,
            loser: stillPlayers.self,
            reason: "disconnect_timeout",
          });
        }, DISCONNECT_GRACE_MS);

        break; // a user can only be mid-battle in one room at a time
      }
    });
  });
};

async function checkAndMatchPlayers(io) {
  if (matchmakingQueue.length < 2) return;

  let player1 = null;
  let player2 = null;

  // Search queue specifically for 2 DISTINCT user IDs
  for (let i = 0; i < matchmakingQueue.length; i++) {
    for (let j = i + 1; j < matchmakingQueue.length; j++) {
      if (matchmakingQueue[i].userId !== matchmakingQueue[j].userId) {
        player1 = matchmakingQueue[i];
        player2 = matchmakingQueue[j];
        break;
      }
    }
    if (player1 && player2) break;
  }

  if (!player1 || !player2) return;

  // Dequeue BEFORE the await below — otherwise a concurrent join_queue can
  // re-select this same pair while we're still awaiting the DB call and
  // spin up two rooms for one pairing.
  matchmakingQueue = matchmakingQueue.filter(
    (p) => p.socketId !== player1.socketId && p.socketId !== player2.socketId
  );

  try {
    // Fast single query using Mongo aggregate $sample
    const randomProblems = await Problem.aggregate([{ $sample: { size: 1 } }]);

    if (!randomProblems || randomProblems.length === 0) {
      console.error("No problems available in Database to start match.");
      matchmakingQueue.push(player1, player2); // couldn't match them — put them back
      return;
    }

    // Never ship the answer key to the clients that are about to race to
    // solve it themselves.
    const { referenceSolutions, ...problemForClients } = randomProblems[0];

    const roomId = `room_${player1.userId}_${player2.userId}_${Date.now()}`;

    const roomPayload = {
      roomId,
      problem: problemForClients,
      startTime: Date.now(),
      player1: { ...player1, passedCases: 0 },
      player2: { ...player2, passedCases: 0 },
    };

    activeRooms.set(roomId, roomPayload);
    scheduleTimeoutSweep(io, roomId, MATCH_DURATION_SECONDS * 1000);
    roomStore.saveRoom(roomPayload);

    // Join sockets to room
    const s1 = io.sockets.sockets.get(player1.socketId);
    const s2 = io.sockets.sockets.get(player2.socketId);
    if (s1) s1.join(roomId);
    if (s2) s2.join(roomId);

    // scheduleTimeoutSweep just attached a live Timeout handle to this same
    // object (it mutates the activeRooms entry in place) — that handle is
    // circular internally and can't cross the Socket.IO/Redis wire, so strip
    // it before broadcasting instead of emitting the raw room reference.
    const { timeoutHandle, ...clientPayload } = roomPayload;
    io.to(roomId).emit("match_found", clientPayload);
    console.log(`[MATCH ENGINE] Room '${roomId}' started: ${player1.username} VS ${player2.username}`);
  } catch (err) {
    console.error("Failure initialising room vectors:", err.message);
    matchmakingQueue.push(player1, player2);
  }
}

module.exports = { initSocketManager };
