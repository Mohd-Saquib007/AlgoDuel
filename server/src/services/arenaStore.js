const { connection } = require("../config/redis");

// Redis-backed mirror of the in-memory arena state (activeArenas, a plain Map
// in arena.service.js) — mirrors roomStore.js's role for battle rooms. Keeps
// a durable copy so a server restart can rehydrate in-flight tournaments
// instead of silently losing everyone's live score/streak.

const ARENA_KEY_PREFIX = "tournament:arena:";
const TTL_BUFFER_SECONDS = 10 * 60; // grace past the tournament's own end time

function keyFor(tournamentId) {
    return `${ARENA_KEY_PREFIX}${tournamentId}`;
}

// JSON.stringify silently turns a Map/Set into "{}" — both must be
// explicitly converted to plain arrays before persisting, and reconstructed
// on load. This is the one place a live tournament's progress can silently
// vanish if the conversion is missed.
function toSerializable(arena) {
    const { endSweepTimer, participants, ...rest } = arena;
    return {
        ...rest,
        participants: Array.from(participants.entries()).map(([userId, p]) => ({
            userId,
            ...p,
            solvedProblemIds: Array.from(p.solvedProblemIds),
        })),
    };
}

function fromSerializable(raw) {
    const { participants, ...rest } = raw;
    const participantsMap = new Map(
        (participants || []).map(({ userId, solvedProblemIds, ...p }) => [
            userId,
            { ...p, solvedProblemIds: new Set(solvedProblemIds || []) },
        ])
    );
    return { ...rest, participants: participantsMap };
}

async function saveArena(arena) {
    try {
        const ttlSeconds = Math.max(
            60,
            Math.ceil((new Date(arena.endTime).getTime() - Date.now()) / 1000) + TTL_BUFFER_SECONDS
        );
        await connection.set(keyFor(arena.tournamentId), JSON.stringify(toSerializable(arena)), "EX", ttlSeconds);
    } catch (err) {
        console.error(`[arenaStore] Failed to persist arena ${arena.tournamentId}:`, err.message);
    }
}

async function deleteArena(tournamentId) {
    try {
        await connection.del(keyFor(tournamentId));
    } catch (err) {
        console.error(`[arenaStore] Failed to delete arena ${tournamentId}:`, err.message);
    }
}

// Called once at boot to rehydrate any arenas that were in-flight when the
// process last exited (crash/restart/deploy).
async function loadAllArenas() {
    try {
        const keys = await connection.keys(`${ARENA_KEY_PREFIX}*`);
        if (!keys.length) return [];

        const values = await connection.mget(keys);
        return values
            .map((v) => {
                try {
                    return fromSerializable(JSON.parse(v));
                } catch {
                    return null;
                }
            })
            .filter(Boolean);
    } catch (err) {
        console.error("[arenaStore] Failed to load persisted arenas:", err.message);
        return [];
    }
}

module.exports = { saveArena, deleteArena, loadAllArenas, toSerializable, fromSerializable };
