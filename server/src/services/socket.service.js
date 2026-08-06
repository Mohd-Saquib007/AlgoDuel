const Problem = require("../models/problem.model");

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
        player1Passed: room.player1.passedCases || 0,
        player2Passed: room.player2.passedCases || 0
      });
    });

    // --- ENQUEUE USER INTO MATCHMAKING POOL ---
    socket.on("join_queue", async (playerData) => {
      const { userId, username, rating } = playerData;
      
      if (!userId) return;

      // Deduplication: Clear stale connections for this user or socket
      matchmakingQueue = matchmakingQueue.filter(
        p => p.socketId !== socket.id && String(p.userId) !== String(userId)
      );

      const newPlayer = {
        socketId: socket.id,
        userId: String(userId),
        username: username || "Anonymous Coder",
        rating: rating || 1200,
        joinedAt: Date.now()
      };

      matchmakingQueue.push(newPlayer);
      console.log(`[QUEUE] Enqueued: ${newPlayer.username} (${newPlayer.userId}). Queue Size: ${matchmakingQueue.length}`);
      
      await checkAndMatchPlayers(io);
    });

    // --- DEQUEUE / CANCEL TRACKER ---
    socket.on("leave_queue", ({ userId }) => {
      const totalBefore = matchmakingQueue.length;
      matchmakingQueue = matchmakingQueue.filter(
        p => p.socketId !== socket.id && String(p.userId) !== String(userId)
      );
      if (matchmakingQueue.length < totalBefore) {
        console.log(`[QUEUE] Player ${userId || socket.id} cleanly removed from queue. Size: ${matchmakingQueue.length}`);
      }
    });

    // --- LIVE PROGRESS / TEST CASE PASSED UPDATE ---
    socket.on("test_case_passed", ({ roomId, userId, passedCases }) => {
      const room = activeRooms.get(roomId);
      if (!room) return;

      const submitterId = String(userId);
      if (submitterId === String(room.player1.userId)) {
        room.player1.passedCases = passedCases;
      } else if (submitterId === String(room.player2.userId)) {
        room.player2.passedCases = passedCases;
      }

      io.to(roomId).emit("opponent_progress_updated", {
        player1Passed: room.player1.passedCases,
        player2Passed: room.player2.passedCases
      });
    });

    // --- SURRENDER / FORFEIT MATCH HANDLER ---
    socket.on("forfeit_match", ({ roomId, userId }) => {
      const room = activeRooms.get(roomId);
      if (!room) return;

      const forfeitUserId = String(userId);
      const p1Id = String(room.player1.userId);
      const p2Id = String(room.player2.userId);

      let winner, loser;

      if (forfeitUserId === p1Id) {
        loser = room.player1;
        winner = room.player2;
      } else if (forfeitUserId === p2Id) {
        loser = room.player2;
        winner = room.player1;
      } else {
        return;
      }

      const durationMs = Date.now() - room.startTime;
      const minutes = Math.floor(durationMs / 60000);
      const seconds = Math.floor((durationMs % 60000) / 1000);

      const matchEndPayload = {
        roomId,
        winnerId: winner.userId,
        winnerName: winner.username,
        loserId: loser.userId,
        loserName: loser.username,
        runtime: "N/A (Forfeit)",
        memory: "N/A",
        duration: `${minutes}m ${seconds}s`,
        ratingChange: 18,
        reason: "forfeit"
      };

      io.to(roomId).emit("match_ended", matchEndPayload);
      activeRooms.delete(roomId);
      console.log(`[BATTLE] Room '${roomId}' ended by forfeit. Winner: ${winner.username}`);
    });

    // --- WIN/LOSS INTERCEPTION LAYER ---
    socket.on("submit_success", ({ roomId, userId, runtime, memory }) => {
      const room = activeRooms.get(roomId);
      if (!room) return;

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

      const durationMs = Date.now() - room.startTime;
      const minutes = Math.floor(durationMs / 60000);
      const seconds = Math.floor((durationMs % 60000) / 1000);

      const matchEndPayload = {
        roomId,
        winnerId: winner.userId,
        winnerName: winner.username,
        loserId: loser.userId,
        loserName: loser.username,
        runtime: runtime || "97 ms",
        memory: memory || "15.2 MB",
        duration: `${minutes}m ${seconds}s`,
        ratingChange: 18,
        reason: "submission"
      };

      io.to(roomId).emit("match_ended", matchEndPayload);
      activeRooms.delete(roomId);
      console.log(`[BATTLE] Room '${roomId}' ended by successful submission. Winner: ${winner.username}`);
    });

    socket.on("disconnect", () => {
      matchmakingQueue = matchmakingQueue.filter(p => p.socketId !== socket.id);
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

  try {
    // Fast single query using Mongo aggregate $sample
    const randomProblems = await Problem.aggregate([{ $sample: { size: 1 } }]);
    
    if (!randomProblems || randomProblems.length === 0) {
      console.error("❌ No problems available in Database to start match.");
      return;
    }

    const randomProblem = randomProblems[0];

    // Safely dequeue matched players only after problem is verified
    matchmakingQueue = matchmakingQueue.filter(
      p => p.socketId !== player1.socketId && p.socketId !== player2.socketId
    );

    const roomId = `room_${player1.userId}_${player2.userId}_${Date.now()}`;

    const roomPayload = {
      roomId,
      problem: randomProblem,
      startTime: Date.now(),
      player1: { ...player1, passedCases: 0 },
      player2: { ...player2, passedCases: 0 }
    };

    activeRooms.set(roomId, roomPayload);

    // Join sockets to room
    const s1 = io.sockets.sockets.get(player1.socketId);
    const s2 = io.sockets.sockets.get(player2.socketId);
    if (s1) s1.join(roomId);
    if (s2) s2.join(roomId);

    io.to(roomId).emit("match_found", roomPayload);
    console.log(`[MATCH ENGINE] Room '${roomId}' started: ${player1.username} VS ${player2.username}`);
  } catch (err) {
    console.error("Failure initialising room vectors:", err.message);
  }
}

module.exports = { initSocketManager };