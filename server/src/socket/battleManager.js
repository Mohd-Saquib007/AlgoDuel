const activeBattles = new Map();

function createBattle(roomId, player1, player2, problem) {

    const battle = {

        roomId,

        player1,

        player2,

        problem,

        status: "ACTIVE",

        startedAt: new Date(),

        submissions: [],

        winner: null,

    };

    activeBattles.set(roomId, battle);

    return battle;
}

function getBattle(roomId) {
    return activeBattles.get(roomId);
}

function removeBattle(roomId) {
    activeBattles.delete(roomId);
}

module.exports = {
    createBattle,
    getBattle,
    removeBattle,
};