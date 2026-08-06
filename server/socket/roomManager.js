const battleRooms = new Map();

function createRoom(player1, player2) {
    const roomId = `battle-${Date.now()}`;

    const room = {
        roomId,

        player1,

        player2,

        status: "WAITING",

        createdAt: new Date(),

        problem: null,

        winner: null,
    };

    battleRooms.set(roomId, room);

    return room;
}

function getRoom(roomId) {
    return battleRooms.get(roomId);
}

function deleteRoom(roomId) {
    battleRooms.delete(roomId);
}

function getAllRooms() {
    return battleRooms;
}

module.exports = {
    createRoom,
    getRoom,
    deleteRoom,
    getAllRooms,
};