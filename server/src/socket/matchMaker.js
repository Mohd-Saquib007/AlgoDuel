const battleManager = require("./battleManager");
const battleService = require("../services/battle.service");

async function createMatch(io, player1, player2) {

    const roomId = `battle-${Date.now()}`;

    const socket1 = io.sockets.sockets.get(player1.socketId);
    const socket2 = io.sockets.sockets.get(player2.socketId);

    if (!socket1 || !socket2) {
        return;
    }

    socket1.join(roomId);
    socket2.join(roomId);

    const problem = await battleService.getRandomProblem();

    const battle = battleManager.createBattle(
        roomId,
        player1,
        player2,
        problem
    );

    console.log(
        `⚔️ Match Found : ${player1.username} vs ${player2.username}`
    );

    io.to(player1.socketId).emit("battle:start", {
        roomId,
        opponent: {
            id: player2.userId,
            username: player2.username,
        },
        problem,
    });

    io.to(player2.socketId).emit("battle:start", {
        roomId,
        opponent: {
            id: player1.userId,
            username: player1.username,
        },
        problem,
    });

    return battle;
}

module.exports = {
    createMatch,
};