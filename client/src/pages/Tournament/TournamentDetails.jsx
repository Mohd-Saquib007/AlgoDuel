import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Calendar,
  Clock,
  Trophy,
  Users,
  Zap,
  Flame,
  Swords,
} from "lucide-react";
import { getTournamentBySlug, getTournamentLeaderboard, joinTournament } from "../../api/tournament";

function formatDate(iso) {
  return new Date(iso).toLocaleString(undefined, {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDuration(startIso, endIso) {
  const ms = new Date(endIso) - new Date(startIso);
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.round((ms % 3600000) / 60000);
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}

function ordinal(n) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

const STATUS_LABEL = { upcoming: "Upcoming Tournament", live: "Live Now", ended: "Tournament Ended" };

function TournamentDetails() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [tournament, setTournament] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (!slug) return;
    getTournamentBySlug(slug)
      .then((res) => setTournament(res.data))
      .catch(() => setError("Tournament not found."))
      .finally(() => setLoading(false));
  }, [slug]);

  useEffect(() => {
    if (!tournament || tournament.status === "upcoming") return;
    getTournamentLeaderboard(slug)
      .then((res) => setLeaderboard(res.data || []))
      .catch(() => {});
  }, [tournament, slug]);

  const handleEnterArena = async () => {
    setJoining(true);
    try {
      await joinTournament(slug);
      navigate(`/tournaments/${slug}/arena`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't join the arena.");
    } finally {
      setJoining(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#1E1E1E] text-white">
        <div className="animate-pulse text-gray-500">Loading tournament...</div>
      </div>
    );
  }

  if (error || !tournament) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#1E1E1E] text-white">
        <p className="text-red-400">{error || "Tournament not found."}</p>
      </div>
    );
  }

  const settings = tournament.settings || {};
  const winPoints = settings.winPoints ?? 2;
  const drawPoints = settings.drawPoints ?? 1;
  const lossPoints = settings.lossPoints ?? 0;
  const streakThreshold = settings.streakThreshold ?? 3;
  const streakMultiplier = settings.streakMultiplier ?? 2;
  const matchDurationSeconds = settings.matchDurationSeconds ?? 300;
  const stats = tournament.liveStats;

  return (
    <div className="min-h-screen bg-[#1E1E1E] text-white">
      <div className="mx-auto max-w-7xl px-6 py-10">
        <span className="rounded-full bg-[#A3FF12]/10 px-4 py-2 text-[#A3FF12]">
          {STATUS_LABEL[tournament.status]}
        </span>

        <h1 className="mt-6 text-5xl font-bold">{tournament.title}</h1>

        {tournament.description && (
          <p className="mt-4 max-w-3xl text-lg text-gray-400">{tournament.description}</p>
        )}

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          <div className="rounded-2xl bg-[#252526] p-6">
            <Calendar className="text-[#A3FF12]" />
            <p className="mt-4 text-gray-400">Starts</p>
            <h3 className="mt-2 text-xl font-bold">{formatDate(tournament.startTime)}</h3>
          </div>

          <div className="rounded-2xl bg-[#252526] p-6">
            <Clock className="text-[#A3FF12]" />
            <p className="mt-4 text-gray-400">Duration</p>
            <h3 className="mt-2 text-xl font-bold">{formatDuration(tournament.startTime, tournament.endTime)}</h3>
          </div>

          <div className="rounded-2xl bg-[#252526] p-6">
            <Swords className="text-[#A3FF12]" />
            <p className="mt-4 text-gray-400">Match Length</p>
            <h3 className="mt-2 text-xl font-bold">{Math.round(matchDurationSeconds / 60)} min duels</h3>
          </div>
        </div>

        {tournament.status === "live" && stats && (
          <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl bg-[#252526] px-6 py-4">
            <Users size={18} className="text-[#A3FF12]" />
            <span className="text-sm text-gray-300">
              <span className="font-bold text-white">{stats.totalParticipants}</span> in the arena —{" "}
              <span className="font-bold text-cyan-400">{stats.inMatch}</span> dueling,{" "}
              <span className="font-bold text-[#A3FF12]">{stats.idle}</span> waiting for a match
            </span>
          </div>
        )}

        {/* Scoring rules */}
        <div className="mt-16 rounded-3xl bg-[#252526] p-8">
          <h2 className="flex items-center gap-2 text-3xl font-bold">
            <Zap className="text-[#A3FF12]" size={26} /> How It Works
          </h2>
          <p className="mt-4 text-gray-400">
            Join anytime the arena is live and you're instantly paired against another player, closest-rating first,
            for a short head-to-head duel — first to solve the problem wins. The moment your duel ends, both of you
            are freed and re-paired again, on and on until the tournament clock runs out. Win a match, chain
            consecutive wins for a streak bonus — from your {ordinal(streakThreshold)} straight win onward, that
            win's points double. A draw or a loss resets your streak.
          </p>
          <div className="mt-6 flex flex-wrap gap-4">
            <span className="rounded-xl bg-[#1E1E1E] px-5 py-3 text-green-400">Win — {winPoints} pts</span>
            <span className="rounded-xl bg-[#1E1E1E] px-5 py-3 text-gray-300">Draw — {drawPoints} pt</span>
            <span className="rounded-xl bg-[#1E1E1E] px-5 py-3 text-red-400">Loss — {lossPoints} pts</span>
            <span className="flex items-center gap-1.5 rounded-xl bg-[#1E1E1E] px-5 py-3 text-orange-400">
              <Flame size={16} /> {streakThreshold}+ streak — {streakMultiplier}x points
            </span>
          </div>
        </div>

        {/* Leaderboard */}
        {tournament.status !== "upcoming" && (
          <div className="mt-16 rounded-3xl bg-[#252526] p-8">
            <h2 className="flex items-center gap-2 text-3xl font-bold">
              <Trophy className="text-[#A3FF12]" size={26} /> {tournament.status === "live" ? "Live Leaderboard" : "Final Standings"}
            </h2>

            {leaderboard.length === 0 ? (
              <p className="mt-6 text-gray-400">No one has scored yet — be the first.</p>
            ) : (
              <div className="mt-6 space-y-2">
                {leaderboard.map((row) => (
                  <div
                    key={row.userId || row._id}
                    className="flex items-center justify-between rounded-xl bg-[#1E1E1E] px-5 py-3"
                  >
                    <div className="flex items-center gap-4">
                      <span className="w-8 text-center font-mono text-gray-500">{row.rank}</span>
                      <span className="font-semibold">{row.username}</span>
                    </div>
                    <div className="flex items-center gap-6 text-sm text-gray-400">
                      <span className="font-mono">{row.wins}W-{row.draws}D-{row.losses}L</span>
                      <span className="font-mono text-[#A3FF12]">{row.score} pts</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tournament.status === "live" && (
          <button
            onClick={handleEnterArena}
            disabled={joining}
            className="mt-16 inline-flex rounded-2xl bg-[#A3FF12] px-10 py-4 text-lg font-bold text-black transition hover:scale-105 disabled:opacity-50"
          >
            {joining ? "Entering..." : "Enter Arena"}
          </button>
        )}
      </div>
    </div>
  );
}

export default TournamentDetails;
