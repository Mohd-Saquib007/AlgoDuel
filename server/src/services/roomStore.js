const { connection } = require("../config/redis");

// Redis-backed mirror of the in-memory battle room state. activeRooms (a
// plain Map in socket.service.js) stays the hot path for reads/writes during
// a live match — this module just keeps a durable copy so a server restart
// (or a second instance, once the Socket.IO Redis adapter is in play) can
// rehydrate in-flight matches instead of silently losing them.

const ROOM_KEY_PREFIX = "battle:room:";
const ROOM_TTL_SECONDS = 30 * 60; // well past the 15-minute match duration + grace

function keyFor(roomId) {
    return `${ROOM_KEY_PREFIX}${roomId}`;
}

// Strip non-serializable/transient fields (timer handles) before persisting.
function toSerializable(room) {
    const { timeoutHandle, ...rest } = room;
    return {
        ...rest,
        player1: { ...rest.player1, disconnectTimer: undefined },
        player2: { ...rest.player2, disconnectTimer: undefined },
    };
}

async function saveRoom(room) {
    try {
        await connection.set(
            keyFor(room.roomId),
            JSON.stringify(toSerializable(room)),
            "EX",
            ROOM_TTL_SECONDS
        );
    } catch (err) {
        console.error(`[roomStore] Failed to persist room ${room.roomId}:`, err.message);
    }
}

async function deleteRoom(roomId) {
    try {
        await connection.del(keyFor(roomId));
    } catch (err) {
        console.error(`[roomStore] Failed to delete room ${roomId}:`, err.message);
    }
}

// Called once at boot to rehydrate any rooms that were in-flight when the
// process last exited (crash/restart/deploy).
async function loadAllRooms() {
    try {
        const keys = await connection.keys(`${ROOM_KEY_PREFIX}*`);
        if (!keys.length) return [];

        const values = await connection.mget(keys);
        return values
            .map((v) => {
                try {
                    return JSON.parse(v);
                } catch {
                    return null;
                }
            })
            .filter(Boolean);
    } catch (err) {
        console.error("[roomStore] Failed to load persisted rooms:", err.message);
        return [];
    }
}

module.exports = { saveRoom, deleteRoom, loadAllRooms };
