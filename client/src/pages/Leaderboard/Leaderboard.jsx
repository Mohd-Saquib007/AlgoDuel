import { useEffect, useState, useCallback } from "react";
import {
  Trophy,
  Crown,
  Medal,
  Search,
  ChevronLeft,
  ChevronRight,
  Swords,
  Target,
  Flame,
} from "lucide-react";
import Card from "../../components/ui/Card";
import { getLeaderboard } from "../../api/user";
import { useAuth } from "../../context/AuthContext";

const RANK_STYLES = {
  1: {
    ring: "ring-2 ring-[#FFD700]/60",
    badge: "bg-[#FFD700] text-black",
    icon: <Crown size={16} className="text-[#FFD700]" />,
  },
  2: {
    ring: "ring-2 ring-[#C0C0C0]/50",
    badge: "bg-[#C0C0C0] text-black",
    icon: <Medal size={16} className="text-[#C0C0C0]" />,
  },
  3: {
    ring: "ring-2 ring-[#CD7F32]/50",
    badge: "bg-[#CD7F32] text-black",
    icon: <Medal size={16} className="text-[#CD7F32]" />,
  },
};

function Avatar({ username, size = "h-10 w-10", textSize = "text-sm" }) {
  const initials = (username || "??").slice(0, 2).toUpperCase();
  return (
    <div
      className={`flex ${size} shrink-0 items-center justify-center rounded-full bg-[#A3FF12] font-semibold text-black ${textSize}`}
    >
      {initials}
    </div>
  );
}

function LeaderboardRow({ entry, isCurrentUser }) {
  const rankStyle = RANK_STYLES[entry.rank];

  return (
    <div
      className={`grid grid-cols-12 items-center gap-3 rounded-2xl border px-4 py-4 transition-all duration-200 sm:gap-4 sm:px-6 ${
        isCurrentUser
          ? "border-[#A3FF12]/50 bg-[#A3FF12]/5"
          : "border-white/5 bg-[#1E1E1E] hover:border-white/10"
      } ${rankStyle ? rankStyle.ring : ""}`}
    >
      {/* Rank */}
      <div className="col-span-2 flex items-center gap-2 sm:col-span-1">
        {rankStyle ? (
          <span
            className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${rankStyle.badge}`}
          >
            {entry.rank}
          </span>
        ) : (
          <span className="flex h-8 w-8 items-center justify-center text-sm font-semibold text-gray-400">
            {entry.rank}
          </span>
        )}
      </div>

      {/* User */}
      <div className="col-span-6 flex items-center gap-3 sm:col-span-4">
        <Avatar username={entry.username} />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white sm:text-base">
            {entry.username}
            {isCurrentUser && (
              <span className="ml-2 rounded-md bg-[#A3FF12]/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#A3FF12]">
                You
              </span>
            )}
          </p>
          {rankStyle && (
            <p className="flex items-center gap-1 text-xs text-gray-500">
              {rankStyle.icon} Top performer
            </p>
          )}
        </div>
      </div>

      {/* Rating */}
      <div className="col-span-4 text-right sm:col-span-2 sm:text-left">
        <p className="flex items-center justify-end gap-1.5 text-sm font-bold text-[#A3FF12] sm:justify-start sm:text-base">
          {entry.rating}
          {!!entry.lastRatingChange && (
            <span
              className={`text-[10px] font-mono font-bold ${
                entry.lastRatingChange > 0 ? "text-green-400" : "text-red-400"
              }`}
            >
              {entry.lastRatingChange > 0 ? `+${entry.lastRatingChange}` : entry.lastRatingChange}
            </span>
          )}
        </p>
        <p className="text-xs text-gray-500">Rating</p>
      </div>

      {/* Problems Solved - hidden on small screens */}
      <div className="col-span-2 hidden text-left sm:block">
        <p className="text-sm font-semibold text-white">{entry.problemsSolved}</p>
        <p className="text-xs text-gray-500">Solved</p>
      </div>

      {/* Battle Record - hidden on small screens */}
      <div className="col-span-2 hidden text-left sm:block">
        <p className="text-sm font-semibold text-white">
          {entry.battleWins}W - {entry.battleLosses}L
        </p>
        <p className="text-xs text-gray-500">{entry.winRate}% win rate</p>
      </div>
    </div>
  );
}

function Leaderboard() {
  const [leaderboard, setLeaderboard] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, totalUsers: 0, limit: 20 });
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const { user } = useAuth();
  const loggedInUsername = user?.username || null;

  const fetchLeaderboard = useCallback(async (page, searchTerm) => {
    setLoading(true);
    setError("");
    try {
      const data = await getLeaderboard({ page, limit: 20, search: searchTerm });
      setLeaderboard(data.leaderboard || []);
      setCurrentUser(data.currentUser || null);
      setPagination(
        data.pagination || { page: 1, totalPages: 1, totalUsers: 0, limit: 20 }
      );
    } catch (err) {
      console.error("Leaderboard fetch failed:", err);
      setError("Couldn't load the leaderboard right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLeaderboard(1, "");
  }, [fetchLeaderboard]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setSearch(searchInput.trim());
    fetchLeaderboard(1, searchInput.trim());
  };

  const goToPage = (nextPage) => {
    if (nextPage < 1 || nextPage > pagination.totalPages) return;
    fetchLeaderboard(nextPage, search);
  };

  const currentUserOnPage = leaderboard.some(
    (entry) => entry.username === loggedInUsername
  );

  return (
    <div className="min-h-screen bg-[#1E1E1E] text-white">
      <div className="mx-auto max-w-5xl px-6 py-10">
        {/* Header */}
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-2 inline-flex items-center gap-2 rounded-md bg-[#A3FF12]/5 px-3 py-1 text-xs font-black uppercase tracking-widest text-[#A3FF12]">
              <Trophy size={14} /> Global Rankings
            </p>
            <h1 className="text-3xl font-bold sm:text-4xl">Leaderboard</h1>
            <p className="mt-1 text-sm text-gray-400">
              See how you stack up against the rest of the arena.
            </p>
          </div>

          <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-72">
            <Search
              size={16}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gray-500"
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by username..."
              className="w-full rounded-xl border border-white/10 bg-[#252526] py-2.5 pl-10 pr-4 text-sm text-white outline-none transition focus:border-[#A3FF12] focus:ring-2 focus:ring-[#A3FF12]/20"
            />
          </form>
        </div>

        {/* Current user summary card */}
        {currentUser && !loading && (
          <Card className="mb-6 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#A3FF12]/10 text-[#A3FF12]">
                  <Target size={18} />
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-gray-500">Your Rank</p>
                  <p className="text-lg font-bold text-white">#{currentUser.rank}</p>
                </div>
              </div>
              <div className="flex items-center gap-6 text-sm">
                <div className="text-right">
                  <p className="font-bold text-[#A3FF12]">{currentUser.rating}</p>
                  <p className="text-xs text-gray-500">Rating</p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-white">{currentUser.problemsSolved}</p>
                  <p className="text-xs text-gray-500">Solved</p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-white">
                    {currentUser.battleWins}W - {currentUser.battleLosses}L
                  </p>
                  <p className="text-xs text-gray-500">Battles</p>
                </div>
              </div>
            </div>
          </Card>
        )}

        {/* Table header - desktop only */}
        <div className="mb-2 hidden grid-cols-12 gap-4 px-6 text-xs font-semibold uppercase tracking-wide text-gray-500 sm:grid">
          <div className="col-span-1">Rank</div>
          <div className="col-span-4">Player</div>
          <div className="col-span-2">Rating</div>
          <div className="col-span-2">Solved</div>
          <div className="col-span-2">Battles</div>
        </div>

        {/* Body */}
        {loading ? (
          <div className="flex min-h-[300px] items-center justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-transparent border-t-[#A3FF12]" />
          </div>
        ) : error ? (
          <Card className="p-8 text-center">
            <p className="text-sm text-gray-400">{error}</p>
            <button
              onClick={() => fetchLeaderboard(pagination.page, search)}
              className="mt-4 rounded-xl border border-white/10 px-4 py-2 text-sm font-semibold text-white hover:border-[#A3FF12] hover:text-[#A3FF12]"
            >
              Retry
            </button>
          </Card>
        ) : leaderboard.length === 0 ? (
          <Card className="p-10 text-center">
            <Swords size={28} className="mx-auto mb-3 text-gray-600" />
            <p className="text-sm text-gray-400">
              {search ? `No players found matching "${search}".` : "No ranked players yet."}
            </p>
          </Card>
        ) : (
          <div className="space-y-3">
            {leaderboard.map((entry) => (
              <LeaderboardRow
                key={entry.userId}
                entry={entry}
                isCurrentUser={entry.username === loggedInUsername}
              />
            ))}

            {/* If logged-in user isn't on this page, pin their row at the bottom */}
            {currentUser && !currentUserOnPage && (
              <>
                <div className="flex items-center gap-3 py-1 text-xs text-gray-600">
                  <div className="h-px flex-1 bg-white/5" />
                  Your position
                  <div className="h-px flex-1 bg-white/5" />
                </div>
                <LeaderboardRow
                  entry={{
                    ...currentUser,
                    battleWins: currentUser.battleWins || 0,
                    battleLosses: currentUser.battleLosses || 0,
                    winRate:
                      (currentUser.battleWins || 0) + (currentUser.battleLosses || 0) > 0
                        ? Math.round(
                            ((currentUser.battleWins || 0) /
                              ((currentUser.battleWins || 0) + (currentUser.battleLosses || 0))) *
                              100
                          )
                        : 0,
                  }}
                  isCurrentUser
                />
              </>
            )}
          </div>
        )}

        {/* Pagination */}
        {!loading && !error && pagination.totalPages > 1 && (
          <div className="mt-8 flex items-center justify-between">
            <p className="text-xs text-gray-500">
              Page {pagination.page} of {pagination.totalPages} · {pagination.totalUsers} players
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => goToPage(pagination.page - 1)}
                disabled={pagination.page <= 1}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 text-gray-300 transition hover:border-[#A3FF12] hover:text-[#A3FF12] disabled:cursor-not-allowed disabled:opacity-30"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                onClick={() => goToPage(pagination.page + 1)}
                disabled={pagination.page >= pagination.totalPages}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 text-gray-300 transition hover:border-[#A3FF12] hover:text-[#A3FF12] disabled:cursor-not-allowed disabled:opacity-30"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default Leaderboard;