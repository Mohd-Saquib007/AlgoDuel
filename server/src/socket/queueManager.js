const matchMaker = require("./matchMaker");

const waitingPlayers = [];

async function joinQueue(io, socket) {

    const exists = waitingPlayers.find(
        (player) =>
            player.userId.toString() === socket.user._id.toString()
    );

    if (exists) {

        socket.emit("battle:queue:error", {
            message: "Already in queue",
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

    if (waitingPlayers.length >= 2) {

        const player1 = waitingPlayers.shift();
        const player2 = waitingPlayers.shift();

        await matchMaker.createMatch(
            io,
            player1,
            player2
        );
    }
}

function leaveQueue(socket) {

    const index = waitingPlayers.findIndex(
        (player) =>
            player.userId.toString() === socket.user._id.toString()
    );

    if (index !== -1) {

        waitingPlayers.splice(index, 1);

        console.log(
            `🔴 ${socket.user.username} left queue`
        );
    }
}

module.exports = {
    joinQueue,
    leaveQueue,
};