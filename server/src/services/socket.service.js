const Problem = require("../models/problem.model");
const User = require("../models/user.model");
const Submission = require("../models/submission.model");
const Tournament = require("../models/tournament.model");
const PlagiarismFlag = require("../models/plagiarismFlag.model");
const Match = require("../models/match.model");
const { calculateEloRatings } = require("../utils/elo");
const { checkPlagiarism } = require("../utils/plagiarism");
const socketAuthMiddleware = require("../middleware/socketAuth.middleware");
const roomStore = require("./roomStore");
const { invalidatePage1 } = require("./leaderboardCache");
const arenaStore = require("./arenaStore");
const arenaService = require("./arena.service");
const { notifyUser } = require("./notification.service");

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

// Persists one row per settled duel (win/loss or draw) so a user's real
// battle history can be queried later — never blocks/throws into callers.
async function recordMatch(room, { winner, loser, isDraw, ratingChange, reason }) {
  try {
    const players = isDraw
      ? [room.player1, room.player2].map((p) => ({
          user: p.userId,
          username: p.username,
          verdict: "Draw",
          ratingChange: ratingChange ? -ratingChange : 0,
        }))
      : [
          { user: winner.userId, username: winner.username, verdict: "Victory", ratingChange: ratingChange || 0 },
          { user: loser.userId, username: loser.username, verdict: "Defeat", ratingChange: ratingChange ? -ratingChange : 0 },
        ];

    await Match.create({
      roomId: room.roomId,
      context: room.tournamentId ? "tournament" : "battle",
      tournament: room.tournamentId || null,
      problem: room.problem?._id,
      problemTitle: room.problem?.title,
      players,
      reason,
      duration: formatDuration(room.startTime),
    });
  } catch (err) {
    console.error("Failed to record match history:", err.message);
  }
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
      // Human review queue (/admin/plagiarism) — this never auto-penalizes
      // anyone, it just gets a flagged pair in front of an admin.
      await PlagiarismFlag.create({
        problem: problemId,
        submissionA: winnerSub._id,
        submissionB: loserSub._id,
        userA: winner.userId,
        userB: loser.userId,
        similarity,
        context: room.tournamentId ? "tournament" : "battle",
        roomId: room.roomId,
      });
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

  // Tournament matches never touch the global Elo ladder — only the
  // tournament's own score/streak. Handled entirely separately and returns
  // before the global-rating code below, which stays untouched for
  // standalone duels.
  if (room.tournamentId) {
    arenaService.recordMatchResult(room.tournamentId, {
      winnerId: winner.userId,
      loserId: loser.userId,
      isDraw: false,
    });

    io.to(roomId).emit("match_ended", {
      roomId,
      tournamentId: room.tournamentId,
      winnerId: winner.userId,
      winnerName: winner.username,
      loserId: loser.userId,
      loserName: loser.username,
      duration: formatDuration(room.startTime),
      reason,
    });
    console.log(`[TOURNAMENT] Match '${roomId}' settled (${reason}). Winner: ${winner.username}`);

    io.to(`arena_${room.tournamentId}`).emit(
      "leaderboard_updated",
      arenaService.getLeaderboardSnapshot(room.tournamentId, { limit: 20 })
    );

    const arenaLink = room.tournamentSlug ? `/tournaments/${room.tournamentSlug}/arena` : "/tournaments";
    notifyUser(io, winner.userId, {
      type: "tournament_match_result",
      title: `You beat ${loser.username}!`,
      message: reason === "forfeit" ? `${loser.username} forfeited the match.` : "Nice solve — back in the pool for your next opponent.",
      link: arenaLink,
    });
    notifyUser(io, loser.userId, {
      type: "tournament_match_result",
      title: `${winner.username} won this round`,
      message: reason === "forfeit" ? "You forfeited — no hard feelings, you're back in the pool." : "Better luck on the next pairing.",
      link: arenaLink,
    });

    if (reason === "submit") {
      runPlagiarismCheck(room, winner, loser);
    }

    recordMatch(room, { winner, loser, isDraw: false, ratingChange: 0, reason });

    await attemptTournamentPairing(io, room.tournamentId); // re-pair the two freed players
    return;
  }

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
    runtime: runtime || "N/A",
    memory: memory || "N/A",
    duration: formatDuration(room.startTime),
    ratingChange,
    winnerNewRating,
    loserNewRating,
    reason,
  };

  io.to(roomId).emit("match_ended", matchEndPayload);
  console.log(`[BATTLE] Room '${roomId}' settled (${reason}). Winner: ${winner.username}`);

  notifyUser(io, winner.userId, {
    type: "battle_result",
    title: `Victory vs ${loser.username}!`,
    message: `+${ratingChange} rating (now ${winnerNewRating}).`,
    link: "/battle/result",
  });
  notifyUser(io, loser.userId, {
    type: "battle_result",
    title: `Defeat vs ${winner.username}`,
    message: `-${ratingChange} rating (now ${loserNewRating}).`,
    link: "/battle/result",
  });

  if (reason === "submit") {
    runPlagiarismCheck(room, winner, loser);
  }

  recordMatch(room, { winner, loser, isDraw: false, ratingChange, reason });
}

async function settleDraw(io, roomId) {
  const room = activeRooms.get(roomId);
  if (!room) return;
  activeRooms.delete(roomId);
  clearRoomTimers(room);
  roomStore.deleteRoom(roomId);

  if (room.tournamentId) {
    arenaService.recordMatchResult(room.tournamentId, {
      winnerId: room.player1.userId,
      loserId: room.player2.userId,
      isDraw: true,
    });

    io.to(roomId).emit("match_ended", {
      roomId,
      tournamentId: room.tournamentId,
      verdict: "Draw",
      winnerId: null,
      duration: formatDuration(room.startTime),
      reason: "timeout",
    });
    console.log(`[TOURNAMENT] Match '${roomId}' timed out — settled as a draw.`);

    io.to(`arena_${room.tournamentId}`).emit(
      "leaderboard_updated",
      arenaService.getLeaderboardSnapshot(room.tournamentId, { limit: 20 })
    );

    const drawArenaLink = room.tournamentSlug ? `/tournaments/${room.tournamentSlug}/arena` : "/tournaments";
    for (const p of [room.player1, room.player2]) {
      notifyUser(io, p.userId, {
        type: "tournament_match_result",
        title: "Match timed out — drawn",
        message: "Neither player finished in time. Back in the pool for your next opponent.",
        link: drawArenaLink,
      });
    }

    recordMatch(room, { isDraw: true, ratingChange: 0, reason: "timeout" });

    await attemptTournamentPairing(io, room.tournamentId);
    return;
  }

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

  for (const p of [room.player1, room.player2]) {
    notifyUser(io, p.userId, {
      type: "battle_result",
      title: "Match timed out — drawn",
      message: `-${DRAW_RATING_PENALTY} rating.`,
      link: "/battle/result",
    });
  }

  recordMatch(room, { isDraw: true, ratingChange: DRAW_RATING_PENALTY, reason: "timeout" });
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

  // arena.service.js can't broadcast itself (finalizeArena fires from a
  // setTimeout or from inside recordMatchResult, neither with access to
  // `io`) — this is the one place that actually owns `io`, so it's the
  // subscriber that turns "a tournament finished" into a client-visible event.
  arenaService.arenaEvents.on("finalized", ({ tournamentId, slug, standings }) => {
    io.to(`arena_${tournamentId}`).emit("arena_ended", { standings });
    console.log(`[TOURNAMENT] Tournament ${tournamentId} finalized — ${standings.length} participant(s) ranked.`);

    const link = slug ? `/tournaments/${slug}` : "/tournaments";
    for (const row of standings) {
      notifyUser(io, row.userId, {
        type: "tournament_ended",
        title: `Tournament finished — you placed #${row.rank}`,
        message: `Final score: ${row.score} pts (${row.wins}W-${row.draws}D-${row.losses}L).`,
        link,
      });
    }
  });

  // Rehydrate rooms and arenas together, THEN reconcile — a tournament
  // participant marked 'in_match' whose room failed to rehydrate (crash,
  // Redis TTL expiry) would otherwise be stranded out of the pairing pool
  // forever, so reconcileParticipantRooms needs both loads to have finished
  // first.
  Promise.all([roomStore.loadAllRooms(), arenaStore.loadAllArenas()]).then(([rooms, arenas]) => {
    // Arenas hydrate FIRST — an already-expired tournament room settles as
    // part of the room loop below and needs arenaService.recordMatchResult
    // to already be able to find its arena, not silently drop the result.
    for (const arena of arenas) {
      arenaService.hydrateArena(arena);
    }
    if (arenas.length) {
      console.log(`[ARENA] Rehydrated ${arenas.length} in-flight tournament(s) from Redis`);
    }

    const now = Date.now();
    for (const room of rooms) {
      activeRooms.set(room.roomId, room);
      // Tournament matches use a per-tournament matchDurationSeconds instead
      // of the fixed 900s standalone-duel duration.
      const durationMs = room.tournamentId
        ? (arenaService.activeArenas.get(room.tournamentId)?.matchDurationSeconds ?? MATCH_DURATION_SECONDS) * 1000
        : MATCH_DURATION_SECONDS * 1000;
      const remainingMs = durationMs - (now - room.startTime);
      if (remainingMs <= 0) {
        settleDraw(io, room.roomId);
      } else {
        scheduleTimeoutSweep(io, room.roomId, remainingMs);
      }
    }
    if (rooms.length) {
      console.log(`[BATTLE] Rehydrated ${rooms.length} in-flight room(s) from Redis`);
    }

    arenaService.reconcileParticipantRooms(activeRooms);
  });

  io.on("connection", (socket) => {
    const authedUser = socket.data.user;
    const authedUserId = String(authedUser._id);

    // Every one of this user's connections (multiple tabs, reconnects) joins
    // the same per-user room — notifyUser() broadcasts here so "am I online"
    // doesn't need any bookkeeping beyond what socket.io already does.
    socket.join(`user_${authedUserId}`);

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

    // --- JOIN A LIVE ARENA TOURNAMENT: enters the continuous-matchmaking pool ---
    socket.on("join_arena", async ({ tournamentId }) => {
      if (!tournamentId) return;

      try {
        // Mirrors tournament.controller.js's REST join handler — the arena
        // may not have been created in memory yet (e.g. this is the first
        // person to open the arena page for this tournament), so hydrate it
        // from Mongo rather than assuming activeArenas already has it.
        let arena = arenaService.activeArenas.get(String(tournamentId));
        if (!arena) {
          const tournamentDoc = await Tournament.findById(tournamentId);
          arena = tournamentDoc ? arenaService.getOrCreateArena(tournamentDoc) : null;
        }

        if (!arena) return socket.emit("arena_sync_error", { message: "Tournament not live" });

        socket.join(`arena_${tournamentId}`);
        const participant = arenaService.joinArena(tournamentId, authedUser, socket.id);

        // If this socket is (re)connecting mid-match — e.g. a page refresh —
        // it needs to rejoin the room's socket.io channel directly, since
        // pairing already happened on a possibly-stale socketId. Tells the
        // client its own live status so it can render the right view
        // without a second round trip.
        let myRoom = null;
        if (participant?.status === "in_match" && participant.currentRoomId && activeRooms.has(participant.currentRoomId)) {
          socket.join(participant.currentRoomId);
          const { timeoutHandle, ...roomForClient } = activeRooms.get(participant.currentRoomId);
          myRoom = roomForClient;
        }

        socket.emit("arena_sync", {
          ...arenaService.getLeaderboardSnapshot(tournamentId, { limit: 20 }),
          myStatus: participant?.status || "idle",
          myRoom,
        });

        // Attempt to pair this newly-idle (or re-idled) participant right away.
        await attemptTournamentPairing(io, tournamentId);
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

      // Also drop them from any tournament idle pools they're sitting in.
      // Unlike the mid-battle loop above, this does NOT break after the
      // first hit — a user can be idle in several tournaments at once
      // (idle is just "on the arena page waiting," not a room invariant).
      for (const [tournamentId, arena] of arenaService.activeArenas.entries()) {
        const participant = arena.participants.get(authedUserId);
        if (participant && participant.status === "idle") {
          arenaService.markAway(tournamentId, authedUserId);
        }
      }
    });
  });
};

// Rating-band matchmaking: prefer the closest-rated available opponent
// within RATING_BAND_BASE Elo, and widen that band the longer a pair has
// been waiting so nobody gets stuck queued forever. This is what the client
// displays as "Delta Range ±100 Elo" — keep both in sync if either changes.
const RATING_BAND_BASE = 100;
const RATING_BAND_EXPAND_PER_SEC = 15;

async function checkAndMatchPlayers(io) {
  if (matchmakingQueue.length < 2) return;

  const now = Date.now();
  let player1 = null;
  let player2 = null;
  let bestGap = Infinity;

  // Scan every distinct-user pair and pick the closest-rated one that's
  // within the (wait-time-expanded) band — not just the first pair found.
  for (let i = 0; i < matchmakingQueue.length; i++) {
    for (let j = i + 1; j < matchmakingQueue.length; j++) {
      const a = matchmakingQueue[i];
      const b = matchmakingQueue[j];
      if (a.userId === b.userId) continue;

      const gap = Math.abs((a.rating || 1200) - (b.rating || 1200));
      const waitedMs = Math.min(now - a.joinedAt, now - b.joinedAt);
      const band = RATING_BAND_BASE + (waitedMs / 1000) * RATING_BAND_EXPAND_PER_SEC;
      if (gap > band) continue;

      if (gap < bestGap) {
        bestGap = gap;
        player1 = a;
        player2 = b;
      }
    }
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

// --- ARENA TOURNAMENT: continuous re-pairing loop ---
// Sequential (not Promise.all) on purpose — at the expected scale of a
// coding-platform tournament (tens of concurrent players, not thousands)
// this isn't a hot path, and sequencing avoids any subtlety from starting
// several rooms for the same tournament concurrently.
async function attemptTournamentPairing(io, tournamentId) {
  const pairs = arenaService.pickPairs(tournamentId); // sync — locks both players per pair
  for (const [userIdA, userIdB] of pairs) {
    await startTournamentMatch(io, tournamentId, userIdA, userIdB);
  }
}

async function startTournamentMatch(io, tournamentId, userIdA, userIdB) {
  const arena = arenaService.activeArenas.get(String(tournamentId));
  if (!arena) return;

  const participantA = arena.participants.get(userIdA);
  const participantB = arena.participants.get(userIdB);
  if (!participantA || !participantB) {
    arenaService.releasePairing(tournamentId, userIdA, userIdB);
    return;
  }

  try {
    let problemForClients;

    if (arena.problemPool.length) {
      const pool = await Problem.find({ _id: { $in: arena.problemPool } }).lean();
      if (!pool.length) throw new Error("Tournament's problem pool has no resolvable problems");
      const { referenceSolutions, ...rest } = pool[Math.floor(Math.random() * pool.length)];
      problemForClients = rest;
    } else {
      const randomProblems = await Problem.aggregate([{ $sample: { size: 1 } }]);
      if (!randomProblems.length) throw new Error("No problems available in database");
      const { referenceSolutions, ...rest } = randomProblems[0];
      problemForClients = rest;
    }

    const roomId = `troom_${tournamentId}_${userIdA}_${userIdB}_${Date.now()}`;

    const roomPayload = {
      roomId,
      tournamentId: String(tournamentId),
      tournamentSlug: arena.slug,
      problem: problemForClients,
      startTime: Date.now(),
      player1: {
        socketId: participantA.socketId,
        userId: userIdA,
        username: participantA.username,
        rating: participantA.tournamentRating,
        passedCases: 0,
      },
      player2: {
        socketId: participantB.socketId,
        userId: userIdB,
        username: participantB.username,
        rating: participantB.tournamentRating,
        passedCases: 0,
      },
    };

    activeRooms.set(roomId, roomPayload);
    arenaService.incrementActiveMatchCount(tournamentId);
    scheduleTimeoutSweep(io, roomId, arena.matchDurationSeconds * 1000);
    roomStore.saveRoom(roomPayload);
    arenaService.setCurrentRoom(tournamentId, userIdA, userIdB, roomId);

    const s1 = io.sockets.sockets.get(participantA.socketId);
    const s2 = io.sockets.sockets.get(participantB.socketId);
    if (s1) s1.join(roomId);
    if (s2) s2.join(roomId);

    const { timeoutHandle, ...clientPayload } = roomPayload;
    io.to(roomId).emit("tournament_match_found", clientPayload);
    console.log(`[TOURNAMENT] Match '${roomId}' started: ${participantA.username} VS ${participantB.username}`);
  } catch (err) {
    console.error(`[TOURNAMENT] Failed to start match for tournament ${tournamentId}:`, err.message);
    arenaService.releasePairing(tournamentId, userIdA, userIdB);
  }
}

module.exports = { initSocketManager };
