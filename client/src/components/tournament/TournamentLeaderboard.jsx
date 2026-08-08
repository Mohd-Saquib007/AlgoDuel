import { Trophy, Flame } from "lucide-react";

// Pure presentational — TournamentArena owns the socket subscription and
// passes the current snapshot down as props, same division of
// responsibility as ContestCard (dumb) vs. its data-fetching parent pages.
function TournamentLeaderboard({ leaderboard, currentUserId, collapsed, onToggle }) {
  return (
    <div className="flex h-full flex-col bg-[#252526]">
      <button
        onClick={onToggle}
        className="flex items-center justify-between border-b border-white/10 px-4 py-3 text-left"
      >
        <span className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-gray-300">
          <Trophy size={16} className="text-[#A3FF12]" /> Leaderboard
        </span>
        <span className="text-xs text-gray-500">{collapsed ? "Show" : "Hide"}</span>
      </button>

      {!collapsed && (
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {(!leaderboard || leaderboard.length === 0) ? (
            <p className="p-3 text-xs text-gray-500">No one has scored yet — be the first.</p>
          ) : (
            leaderboard.map((row) => {
              const isMe = String(row.userId) === String(currentUserId);
              return (
                <div
                  key={row.userId}
                  className={`rounded-xl px-3 py-2 text-sm ${
                    isMe ? "border border-[#A3FF12]/50 bg-[#A3FF12]/5" : "bg-[#1E1E1E]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 text-center font-mono text-xs text-gray-500">{row.rank}</span>
                      <span className="truncate font-semibold">{row.username}{isMe ? " (You)" : ""}</span>
                      {row.winStreak > 1 && (
                        <span className="flex items-center gap-0.5 text-[10px] font-bold text-orange-400">
                          <Flame size={11} /> {row.winStreak}
                        </span>
                      )}
                      {row.status === "in_match" && (
                        <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse" title="Currently dueling" />
                      )}
                    </div>
                    <span className="font-mono font-bold text-[#A3FF12]">{row.score}</span>
                  </div>
                  <p className="mt-0.5 pl-7 text-[10px] text-gray-500 font-mono">
                    {row.wins}W-{row.draws}D-{row.losses}L
                  </p>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

export default TournamentLeaderboard;
