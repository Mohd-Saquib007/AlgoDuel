const { EventEmitter } = require("events");
const TournamentResult = require("../models/tournamentResult.model");
const { getExpectedScore } = require("../utils/elo");
const arenaStore = require("./arenaStore");

// In-process live state for every Arena Tournament currently running —
// mirrors the activeRooms Map pattern in socket.service.js. Deliberately
// does NOT import `io`: broadcasting AND actual room/match creation are the
// caller's responsibility (socket.service.js), keeping this module a pure
// pairing + scoring state machine that socket.service.js drives.
const activeArenas = new Map();

// finalizeArena can fire from a setTimeout (the end-sweep) or from inside
// recordMatchResult (deferred finalize draining) — neither has an `io`
// reference to broadcast with. This event lets socket.service.js (which DOES
// own `io`) subscribe once at startup and emit "arena_ended" without this
// module needing to import socket.io at all.
const arenaEvents = new EventEmitter();

// Small fixed-K nudge to each player's TOURNAMENT-LOCAL rating only — never
// writes to User.rating. This exists purely so pairing quality adapts as an
// event progresses (a player on a hot streak faces tougher opponents),
// exactly like Lichess arenas do, without polluting the main ladder.
const PAIRING_RATING_K = 12;
const MIN_TOURNAMENT_RATING = 100;

function tournamentStatus(tournament) {
    const now = Date.now();
    if (now < new Date(tournament.startTime).getTime()) return "upcoming";
    if (now > new Date(tournament.endTime).getTime()) return "ended";
    return "live";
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
        slug: tournamentDoc.slug,
        startTime: tournamentDoc.startTime,
        endTime: tournamentDoc.endTime,
        matchDurationSeconds: tournamentDoc.settings?.matchDurationSeconds ?? 300,
        problemPool: (tournamentDoc.problemPool || []).map((p) => String(p)),
        settings: {
            winPoints: tournamentDoc.settings?.winPoints ?? 2,
            drawPoints: tournamentDoc.settings?.drawPoints ?? 1,
            lossPoints: tournamentDoc.settings?.lossPoints ?? 0,
            streakThreshold: tournamentDoc.settings?.streakThreshold ?? 3,
            streakMultiplier: tournamentDoc.settings?.streakMultiplier ?? 2,
        },
        participants: new Map(),
        activeMatchCount: 0,
        finalizePending: false,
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

// Idempotent — adds a participant at status:'idle' if absent (this is what
// "late join starts at zero" means here). A participant who went 'away'
// (disconnected while idle) flips back to 'idle' on reconnect without
// losing their accumulated score/streak. 'in_match'/'idle' participants are
// left alone, just refreshing socketId so a stale id isn't used later.
function joinArena(tournamentId, user, socketId) {
    const arena = activeArenas.get(String(tournamentId));
    if (!arena) return null;

    const userId = String(user._id || user.id);
    let participant = arena.participants.get(userId);

    if (!participant) {
        participant = {
            username: user.username,
            socketId,
            tournamentRating: user.rating || 1200,
            score: 0,
            winStreak: 0,
            wins: 0,
            draws: 0,
            losses: 0,
            matchesPlayed: 0,
            status: "idle",
            currentRoomId: null,
            lastOpponentId: null,
            lastScoreAt: Date.now(),
        };
        arena.participants.set(userId, participant);
    } else {
        // A REST-layer join (no live socket, socketId===null) must never
        // clobber an already-connected participant's real socketId — only
        // overwrite it when a genuine socket id is provided.
        if (socketId) participant.socketId = socketId;
        if (participant.status === "away") participant.status = "idle";
    }

    arenaStore.saveArena(arena);
    return participant;
}

// Sync setter used by the disconnect handler — marks an idle participant
// "away" (excluded from pairing) WITHOUT deleting them, so a network blip
// between matches doesn't wipe out accumulated score/streak. joinArena()
// restores them to 'idle' on reconnect.
function markAway(tournamentId, userId) {
    const arena = activeArenas.get(String(tournamentId));
    const participant = arena?.participants.get(String(userId));
    if (participant && participant.status === "idle") {
        participant.status = "away";
    }
}

// Pure, fully synchronous, no `await` anywhere in it — this is what makes
// pairing race-free. Node can't interleave a synchronous function with
// another call to itself, so by the time this returns, every paired
// participant is already flipped to 'in_match' and can't be double-picked
// by a concurrent invocation, the same guarantee checkAndMatchPlayers relies
// on by dequeuing before its first await.
function pickPairs(tournamentId) {
    const arena = activeArenas.get(String(tournamentId));
    if (!arena) return [];

    // No new pairings once the tournament is ending/ended — in-flight
    // matches keep running on their own timers, they just don't spawn more.
    if (Date.now() >= new Date(arena.endTime).getTime() || arena.finalizePending) return [];

    const idle = Array.from(arena.participants.entries())
        .filter(([, p]) => p.status === "idle")
        .map(([userId, p]) => ({ userId, tournamentRating: p.tournamentRating, lastOpponentId: p.lastOpponentId }))
        .sort((a, b) => a.tournamentRating - b.tournamentRating);

    const used = new Set();
    const pairs = [];

    for (let i = 0; i < idle.length; i++) {
        if (used.has(idle[i].userId)) continue;
        const a = idle[i];

        const otherCandidatesCount = idle.filter(
            (p) => !used.has(p.userId) && p.userId !== a.userId
        ).length;

        // First pass: nearest non-conflicting candidate (rematch avoidance),
        // only enforced when at least one other idle candidate exists —
        // with just 2 idle total there IS no alternative, so this correctly
        // falls through to pairing them anyway (the "only 2 players" case).
        let partner = null;
        if (otherCandidatesCount >= 1) {
            for (let j = i + 1; j < idle.length; j++) {
                if (used.has(idle[j].userId)) continue;
                if (idle[j].lastOpponentId === a.userId) continue;
                partner = idle[j];
                break;
            }
        }

        // Fallback: nearest unused candidate regardless of conflict —
        // guarantees termination even in a small, all-conflicting pool.
        if (!partner) {
            for (let j = i + 1; j < idle.length; j++) {
                if (used.has(idle[j].userId)) continue;
                partner = idle[j];
                break;
            }
        }

        if (!partner) continue; // odd one out — stays idle until next sweep

        used.add(a.userId);
        used.add(partner.userId);
        pairs.push([a.userId, partner.userId]);

        const pa = arena.participants.get(a.userId);
        const pb = arena.participants.get(partner.userId);
        pa.status = "in_match";
        pb.status = "in_match";
    }

    if (pairs.length) arenaStore.saveArena(arena);
    return pairs;
}

// Rollback for when room creation fails after pickPairs already locked a
// pair — resets both to 'idle' without touching score/streak/matchesPlayed,
// so they aren't stranded 'in_match' forever.
function releasePairing(tournamentId, userIdA, userIdB) {
    const arena = activeArenas.get(String(tournamentId));
    if (!arena) return;
    for (const userId of [userIdA, userIdB]) {
        const p = arena.participants.get(String(userId));
        if (p && p.status === "in_match") {
            p.status = "idle";
            p.currentRoomId = null;
        }
    }
    arenaStore.saveArena(arena);
}

function incrementActiveMatchCount(tournamentId) {
    const arena = activeArenas.get(String(tournamentId));
    if (arena) arena.activeMatchCount += 1;
}

function setCurrentRoom(tournamentId, userIdA, userIdB, roomId) {
    const arena = activeArenas.get(String(tournamentId));
    if (!arena) return;
    for (const userId of [userIdA, userIdB]) {
        const p = arena.participants.get(String(userId));
        if (p) p.currentRoomId = roomId;
    }
    arenaStore.saveArena(arena);
}

// Fully synchronous — the activeMatchCount decrement + zero-check must be
// one atomic step for the finalize-deferral logic to be race-free (same
// reasoning as pickPairs staying synchronous).
function recordMatchResult(tournamentId, { winnerId, loserId, isDraw }) {
    const arena = activeArenas.get(String(tournamentId));
    if (!arena) return null;

    const winner = arena.participants.get(String(winnerId));
    const loser = arena.participants.get(String(loserId));
    if (!winner || !loser) return null;

    const { winPoints, drawPoints, lossPoints, streakThreshold, streakMultiplier } = arena.settings;

    if (isDraw) {
        winner.score += drawPoints;
        loser.score += drawPoints;
        winner.winStreak = 0;
        loser.winStreak = 0;
        winner.draws += 1;
        loser.draws += 1;
    } else {
        // Post-increment streak check: increment first, THEN decide the
        // multiplier from the new value — checking before incrementing
        // would off-by-one the streak threshold (a 3rd win must already
        // read winStreak===3 to double, not 2).
        const newStreak = winner.winStreak + 1;
        const doubled = newStreak >= streakThreshold;
        winner.score += doubled ? winPoints * streakMultiplier : winPoints;
        winner.winStreak = newStreak;
        winner.wins += 1;

        loser.score += lossPoints;
        loser.winStreak = 0;
        loser.losses += 1;
    }

    // Tournament-local pairing-rating nudge — never touches User.rating.
    const expectedWinner = isDraw ? 0.5 : getExpectedScore(winner.tournamentRating, loser.tournamentRating);
    const delta = Math.round(PAIRING_RATING_K * ((isDraw ? 0.5 : 1) - expectedWinner));
    winner.tournamentRating = Math.max(MIN_TOURNAMENT_RATING, winner.tournamentRating + delta);
    loser.tournamentRating = Math.max(MIN_TOURNAMENT_RATING, loser.tournamentRating - delta);

    for (const p of [winner, loser]) {
        p.status = "idle";
        p.currentRoomId = null;
        p.matchesPlayed += 1;
        p.lastScoreAt = Date.now();
    }
    winner.lastOpponentId = String(loserId);
    loser.lastOpponentId = String(winnerId);

    arena.activeMatchCount = Math.max(0, arena.activeMatchCount - 1);
    arenaStore.saveArena(arena);

    if (arena.finalizePending && arena.activeMatchCount === 0) {
        finalizeArena(tournamentId);
    }

    return { changed: true };
}

function getLeaderboardSnapshot(tournamentId, { limit = 20 } = {}) {
    const arena = activeArenas.get(String(tournamentId));
    if (!arena) return { leaderboard: [], totalParticipants: 0 };

    const rows = Array.from(arena.participants.entries())
        .map(([userId, p]) => ({
            userId,
            username: p.username,
            score: p.score,
            wins: p.wins,
            draws: p.draws,
            losses: p.losses,
            winStreak: p.winStreak,
            matchesPlayed: p.matchesPlayed,
            status: p.status,
            lastScoreAt: p.lastScoreAt,
        }))
        .sort((a, b) => b.score - a.score || b.wins - a.wins || a.lastScoreAt - b.lastScoreAt)
        .slice(0, limit)
        .map((row, i) => ({ rank: i + 1, ...row }));

    return { leaderboard: rows, totalParticipants: arena.participants.size };
}

// Live status snapshot (participant/idle/in-match counts) for the details
// page — cheap, no DB round trip.
function getArenaStats(tournamentId) {
    const arena = activeArenas.get(String(tournamentId));
    if (!arena) return null;
    let idle = 0, inMatch = 0, away = 0;
    for (const p of arena.participants.values()) {
        if (p.status === "idle") idle++;
        else if (p.status === "in_match") inMatch++;
        else away++;
    }
    return { totalParticipants: arena.participants.size, idle, inMatch, away };
}

// Called once at boot after BOTH roomStore.loadAllRooms() and
// arenaStore.loadAllArenas() have resolved — if a room failed to rehydrate
// (crash mid-match, TTL expiry, etc.) but an arena still thinks a
// participant is 'in_match' in it, that participant would otherwise be
// stranded out of the pool forever. Reset them to idle instead.
function reconcileParticipantRooms(activeRooms) {
    for (const arena of activeArenas.values()) {
        for (const p of arena.participants.values()) {
            if (p.status === "in_match" && !activeRooms.has(p.currentRoomId)) {
                p.status = "idle";
                p.currentRoomId = null;
            }
        }
    }
}

// Defers until in-flight matches drain: if matches are still running when
// the tournament's end-sweep timer fires, mark finalizePending and return
// without clearing state — their results still count. recordMatchResult
// re-invokes this same function once the last match drains, so there's one
// source of truth for "how to finalize," not two.
async function finalizeArena(tournamentId) {
    const id = String(tournamentId);
    const arena = activeArenas.get(id);
    if (!arena) return null; // already finalized — guards double-fire

    if (arena.activeMatchCount > 0) {
        arena.finalizePending = true;
        return null;
    }

    activeArenas.delete(id);
    if (arena.endSweepTimer) clearTimeout(arena.endSweepTimer);
    arenaStore.deleteArena(id);

    const standings = Array.from(arena.participants.entries())
        .map(([userId, p]) => ({
            userId,
            username: p.username,
            score: p.score,
            wins: p.wins,
            draws: p.draws,
            losses: p.losses,
            matchesPlayed: p.matchesPlayed,
            lastScoreAt: p.lastScoreAt,
        }))
        .sort((a, b) => b.score - a.score || b.wins - a.wins || a.lastScoreAt - b.lastScoreAt)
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
                    wins: row.wins,
                    draws: row.draws,
                    losses: row.losses,
                    matchesPlayed: row.matchesPlayed,
                }))
            );
        }
    } catch (err) {
        console.error(`[arena.service] Failed to persist final standings for tournament ${id}:`, err.message);
    }

    arenaEvents.emit("finalized", { tournamentId: id, slug: arena.slug, standings });
    return standings;
}

module.exports = {
    activeArenas,
    arenaEvents,
    tournamentStatus,
    getOrCreateArena,
    hydrateArena,
    joinArena,
    markAway,
    pickPairs,
    releasePairing,
    incrementActiveMatchCount,
    setCurrentRoom,
    recordMatchResult,
    getLeaderboardSnapshot,
    getArenaStats,
    reconcileParticipantRooms,
    finalizeArena,
};
