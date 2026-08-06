const Problem = require("../models/problem.model");
const User = require("../models/user.model");
const { calculateEloRatings } = require("../utils/elo");

let matchmakingQueue = []; 
const activeRooms = new Map(); 

const initSocketManager = (io, app) => {
  app.set("activeRooms", activeRooms);
  app.set("io", io);

  io.on("connection", (socket) => {
    
    // --- AUTHENTICATE BATTLE ROOM JOIN ON RELOAD ---
    socket.on("reconnect_to_room", ({ roomId, userId }) => {
      const room = activeRooms.get(roomId);
      if (!room) return;

      socket.join(roomId);
      
      const elapsedSeconds = Math.floor((Date.now() - room.startTime) / 1000);
      const currentRemaining = Math.max(0, 900 - elapsedSeconds);

      socket.emit("room_sync", {
        timeLeft: currentRemaining,
        player1Passed: room.player1.passedCases,
        player2Passed: room.player2.passedCases
      });
    });

    socket.on("join_queue", async (playerData) => {
      const { userId, username, rating } = playerData;
      matchmakingQueue = matchmakingQueue.filter(p => p.userId !== userId);

      const newPlayer = {
        socketId: socket.id,
        userId,
        username,
        rating: rating || 1200,
        joinedAt: Date.now()
      };

      matchmakingQueue.push(newPlayer);
      checkAndMatchPlayers(io);
    });

    // --- 🟢 FIXED: DYNAMIC WIN/LOSS INTERCEPTION LAYER ---
    socket.on("submit_success", async ({ roomId, userId, runtime, memory }) => {
      const room = activeRooms.get(roomId);
      if (!room) return;

      // Force cast all IDs to strings to eliminate object reference comparisons
      const currentSubmitterId = String(userId);
      const p1Id = String(room.player1.userId);
      const p2Id = String(room.player2.userId);

      let winner, loser;

      if (currentSubmitterId === p1Id) {
        winner = room.player1;
        loser = room.player2;
      } else if (currentSubmitterId === p2Id) {
        winner = room.player2;
        loser = room.player1;
      } else {
        console.warn(`🚨 Submission from unauthorized user context: ${userId}`);
        return;
      }

      // Clear the room immediately so a duplicate "submit_success" firing
      // (e.g. a race on double-click) can never double-apply a rating change.
      activeRooms.delete(roomId);

      const durationMs = Date.now() - room.startTime;
      const minutes = Math.floor(durationMs / 60000);
      const seconds = Math.floor((durationMs % 60000) / 1000);

      let ratingChange = 18; // sane fallback if the DB update below fails
      let winnerNewRating = winner.rating || 1200;
      let loserNewRating = loser.rating || 1200;

      try {
        const [winnerDoc, loserDoc] = await Promise.all([
          User.findById(winner.userId),
          User.findById(loser.userId),
        ]);

        if (winnerDoc && loserDoc) {
          const winnerBattlesPlayed =
            (winnerDoc.battleWins || 0) + (winnerDoc.battleLosses || 0);

          const eloResult = calculateEloRatings(
            winnerDoc.rating || 1200,
            loserDoc.rating || 1200,
            { winnerBattlesPlayed }
          );

          ratingChange = eloResult.ratingChange;
          winnerNewRating = eloResult.winnerNewRating;
          loserNewRating = eloResult.loserNewRating;

          winnerDoc.rating = winnerNewRating;
          winnerDoc.highestRating = Math.max(
            winnerDoc.highestRating || 0,
            winnerNewRating
          );
          winnerDoc.battleWins = (winnerDoc.battleWins || 0) + 1;
          winnerDoc.currentStreak = (winnerDoc.currentStreak || 0) + 1;

          loserDoc.rating = loserNewRating;
          loserDoc.battleLosses = (loserDoc.battleLosses || 0) + 1;
          loserDoc.currentStreak = 0;

          await Promise.all([winnerDoc.save(), loserDoc.save()]);
        } else {
          console.warn(
            `🚨 Could not load both players for Elo update (room ${roomId})`
          );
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
        runtime: runtime || "97 ms",
        memory: memory || "15.2 MB",
        duration: `${minutes}m ${seconds}s`,
        ratingChange,
        winnerNewRating,
        loserNewRating,
      };

      // Broadcast the targeted final scores to the room matrix
      io.to(roomId).emit("match_ended", matchEndPayload);
    });

    socket.on("leave_queue", ({ userId }) => {
      matchmakingQueue = matchmakingQueue.filter(p => p.userId !== userId);
    });

    socket.on("disconnect", () => {
      matchmakingQueue = matchmakingQueue.filter(p => p.socketId !== socket.id);
    });
  });
};

async function checkAndMatchPlayers(io) {
  if (matchmakingQueue.length < 2) return;

  const player1 = matchmakingQueue.shift();
  const player2 = matchmakingQueue.shift();

  const roomId = `room_${player1.userId}_${player2.userId}_${Date.now()}`;

  try {
    const randomProblem = await Problem.findOne().skip(
      Math.floor(Math.random() * await Problem.countDocuments())
    ).lean();

    const roomPayload = {
      roomId,
      problem: randomProblem,
      startTime: Date.now(),
      player1: { ...player1, passedCases: 0 },
      player2: { ...player2, passedCases: 0 }
    };

    activeRooms.set(roomId, roomPayload);

    io.to(player1.socketId).emit("match_found", roomPayload);
    io.to(player2.socketId).emit("match_found", roomPayload);
  } catch (err) {
    console.error("Failure initialising room vectors:", err.message);
  }
}

module.exports = { initSocketManager };