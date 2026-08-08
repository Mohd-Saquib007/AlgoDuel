const TournamentResult = require("../models/tournamentResult.model");
const arenaStore = require("./arenaStore");

// In-process live state for every Arena Tournament currently running —
// mirrors the activeRooms Map pattern in socket.service.js. Deliberately
// does NOT import `io`: broadcasting is the caller's responsibility
// (socket.service.js for join/leave, submission.controller.js via
// req.app.get("io")), keeping this module a pure state machine.
const activeArenas = new Map();

function tournamentStatus(tournament) {
    const now = Date.now();
    if (now < new Date(tournament.startTime).getTime()) return "upcoming";
    if (now > new Date(tournament.endTime).getTime()) return "ended";
    return "live";
}

// tournamentDoc must have `problems.problem` populated with at least
// `difficulty` — callers use .populate("problems.problem", "difficulty").
function buildArenaProblems(tournamentDoc) {
    return tournamentDoc.problems.map((entry) => ({
        problem: String(entry.problem?._id || entry.problem),
        difficulty: entry.problem?.difficulty || "Easy",
        points: entry.points ?? null,
        order: entry.order || 0,
        unlockOffsetSeconds: entry.unlockOffsetSeconds || 0,
    }));
}

// Hydrate-or-init a live arena from a Tournament doc. Refuses anything that
// isn't currently "live" — callers should check tournamentStatus() first if
// they want a friendlier error than a null return.
function getOrCreateArena(tournamentDoc) {
    const tournamentId = String(tournamentDoc._id);
    const existing = activeArenas.get(tournamentId);
    if (existing) return existing;

    if (tournamentStatus(tournamentDoc) !== "live") return null;

    const arena = {
        tournamentId,
        startTime: tournamentDoc.startTime,
        endTime: tournamentDoc.endTime,
        problems: buildArenaProblems(tournamentDoc),
        settings: {
            pointsBase: {
                easy: tournamentDoc.settings?.pointsBase?.easy ?? 100,
                medium: tournamentDoc.settings?.pointsBase?.medium ?? 250,
                hard: tournamentDoc.settings?.pointsBase?.hard ?? 500,
            },
            streakBonusPercent: tournamentDoc.settings?.streakBonusPercent ?? 0.10,
            streakCap: tournamentDoc.settings?.streakCap ?? 5,
        },
        participants: new Map(),
        endSweepTimer: null,
    };

    activeArenas.set(tournamentId, arena);
    scheduleEndSweep(arena);
    return arena;
}

// Rehydrates an arena loaded verbatim from arenaStore (already has
// participants/etc.) rather than building fresh state from a Tournament doc.
function hydrateArena(arena) {
    if (activeArenas.has(arena.tournamentId)) return activeArenas.get(arena.tournamentId);
    arena.endSweepTimer = null;
    activeArenas.set(arena.tournamentId, arena);
    scheduleEndSweep(arena);
    return arena;
}

function scheduleEndSweep(arena) {
    const remainingMs = new Date(arena.endTime).getTime() - Date.now();
    if (remainingMs <= 0) {
        finalizeArena(arena.tournamentId);
        return;
    }
    arena.endSweepTimer = setTimeout(() => finalizeArena(arena.tournamentId), remainingMs);
}

// Idempotent — adds a participant at score 0/streak 0 if absent (this is
// what "late join starts at zero" actually means). Must be called both from
// the socket join_arena handler AND the REST submission path, so a user who
// never opens a socket still gets scored.
function joinArena(tournamentId, user) {
    const arena = activeArenas.get(String(tournamentId));
    if (!arena) return null;

    const userId = String(user._id || user.id);
    if (!arena.participants.has(userId)) {
        arena.participants.set(userId, {
            username: user.username,
            score: 0,
            streak: 0,
            solvedProblemIds: new Set(),
            lastScoreAt: Date.now(),
        });
        arenaStore.saveArena(arena);
    }
    return arena.participants.get(userId);
}

// Must stay fully synchronous — no `await` inside. It runs after the only
// await in submission.controller.js's createSubmission (the BullMQ grading
// wait), so keeping this a plain synchronous function makes the
// read-check-mutate sequence atomic per call and double-submit races
// impossible. Redis persistence below is fire-and-forget, exactly like
// roomStore.saveRoom(room) is for battle rooms.
function recordSubmission(tournamentId, userId, { problemId, verdict }) {
    const arena = activeArenas.get(String(tournamentId));
    if (!arena) return { changed: false };

    const participant = arena.participants.get(String(userId));
    if (!participant) return { changed: false };

    const pid = String(problemId);

    // Resubmitting an already-solved problem is fully inert, regardless of
    // verdict — must be checked BEFORE the verdict branch, otherwise a wrong
    // resubmission to a problem solved long ago would wrongly zero a streak
    // built on other problems since.
    if (participant.solvedProblemIds.has(pid)) {
        return { changed: false, participant, awardedPoints: 0 };
    }

    if (verdict !== "Accepted") {
        const streakChanged = participant.streak !== 0;
        participant.streak = 0;
        if (streakChanged) arenaStore.saveArena(arena);
        return { changed: streakChanged, participant, awardedPoints: 0 };
    }

    const problemEntry = arena.problems.find((p) => p.problem === pid);
    if (!problemEntry) return { changed: false }; // not part of this tournament

    const difficultyKey = (problemEntry.difficulty || "easy").toLowerCase();
    const basePoints = problemEntry.points ?? arena.settings.pointsBase[difficultyKey] ?? 100;
    const multiplier = 1 + Math.min(participant.streak, arena.settings.streakCap) * arena.settings.streakBonusPercent;
    const awardedPoints = Math.round(basePoints * multiplier);

    participant.score += awardedPoints;
    participant.streak += 1; // increments AFTER this award's multiplier is computed
    participant.solvedProblemIds.add(pid);
    participant.lastScoreAt = Date.now();

    arenaStore.saveArena(arena);
    return { changed: true, participant, awardedPoints };
}

function getLeaderboardSnapshot(tournamentId, { limit = 20 } = {}) {
    const arena = activeArenas.get(String(tournamentId));
    if (!arena) return { leaderboard: [], totalParticipants: 0 };

    const rows = Array.from(arena.participants.entries())
        .map(([userId, p]) => ({
            userId,
            username: p.username,
            score: p.score,
            streak: p.streak,
            solvedCount: p.solvedProblemIds.size,
            lastScoreAt: p.lastScoreAt,
        }))
        .sort((a, b) => b.score - a.score || a.lastScoreAt - b.lastScoreAt)
        .slice(0, limit)
        .map((row, i) => ({ rank: i + 1, ...row }));

    return { leaderboard: rows, totalParticipants: arena.participants.size };
}

async function finalizeArena(tournamentId) {
    const id = String(tournamentId);
    const arena = activeArenas.get(id);
    if (!arena) return null; // already finalized — guards double-fire

    activeArenas.delete(id);
    if (arena.endSweepTimer) clearTimeout(arena.endSweepTimer);
    arenaStore.deleteArena(id);

    const standings = Array.from(arena.participants.entries())
        .map(([userId, p]) => ({
            userId,
            username: p.username,
            score: p.score,
            problemsSolved: p.solvedProblemIds.size,
            lastScoreAt: p.lastScoreAt,
        }))
        .sort((a, b) => b.score - a.score || a.lastScoreAt - b.lastScoreAt)
        .map((row, i) => ({ rank: i + 1, ...row }));

    try {
        if (standings.length) {
            await TournamentResult.insertMany(
                standings.map((row) => ({
                    tournament: id,
                    user: row.userId,
                    username: row.username,
                    rank: row.rank,
                    score: row.score,
                    problemsSolved: row.problemsSolved,
                }))
            );
        }
    } catch (err) {
        console.error(`[arena.service] Failed to persist final standings for tournament ${id}:`, err.message);
    }

    return standings;
}

module.exports = {
    activeArenas,
    tournamentStatus,
    getOrCreateArena,
    hydrateArena,
    joinArena,
    recordSubmission,
    getLeaderboardSnapshot,
    finalizeArena,
};
