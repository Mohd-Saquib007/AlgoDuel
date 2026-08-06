const roomManager = require("./roomManager");
const waitingPlayers = [];

// Join Queue
function joinQueue(io, socket) {
    const alreadyInQueue = waitingPlayers.find(
        (player) => player.userId.toString() === socket.user._id.toString()
    );

    if (alreadyInQueue) {
        socket.emit("battle:queue:error", {
            message: "You are already in queue.",
        });
        return;
    }

    waitingPlayers.push({
        userId: socket.user._id,
        username: socket.user.username,
        socketId: socket.id,
    });

    console.log(`🟢 ${socket.user.username} joined queue`);

    socket.emit("battle:queue:waiting");

    findMatch(io);
}

// Leave Queue
function leaveQueue(socket) {
    const index = waitingPlayers.findIndex(
        (player) => player.userId.toString() === socket.user._id.toString()
    );

    if (index !== -1) {
        console.log(`🔴 ${socket.user.username} left queue`);
        waitingPlayers.splice(index, 1);
    }
}

// Matchmaking
function findMatch(io) {

    if (waitingPlayers.length < 2) return;

    const player1 = waitingPlayers.shift();
    const player2 = waitingPlayers.shift();

    const room = roomManager.createRoom(player1, player2);

    io.sockets.sockets.get(player1.socketId)?.join(room.roomId);
    io.sockets.sockets.get(player2.socketId)?.join(room.roomId);

    console.log(
        `⚔️ Match Found : ${player1.username} vs ${player2.username}`
    );

    io.to(player1.socketId).emit("battle:match:found", {
        roomId: room.roomId,
        opponent: {
            id: player2.userId,
            username: player2.username,
        },
    });

    io.to(player2.socketId).emit("battle:match:found", {
        roomId: room.roomId,
        opponent: {
            id: player1.userId,
            username: player1.username,
        },
    });
}

module.exports = {
    joinQueue,
    leaveQueue,
};