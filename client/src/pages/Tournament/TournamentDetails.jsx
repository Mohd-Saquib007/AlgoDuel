import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Calendar,
  Clock,
  Trophy,
  Flag,
  ArrowRight,
  Lock,
  Zap,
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

function formatUnlocksIn(iso) {
  const ms = new Date(iso) - Date.now();
  if (ms <= 0) return "unlocking...";
  const minutes = Math.ceil(ms / 60000);
  return `unlocks in ${minutes}m`;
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

  const pointsBase = tournament.settings?.pointsBase || { easy: 100, medium: 250, hard: 500 };
  const streakBonusPercent = tournament.settings?.streakBonusPercent ?? 0.10;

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
            <Flag className="text-[#A3FF12]" />
            <p className="mt-4 text-gray-400">Problems</p>
            <h3 className="mt-2 text-xl font-bold">{tournament.problems?.length ?? "—"}</h3>
          </div>
        </div>

        {/* Scoring rules */}
        <div className="mt-16 rounded-3xl bg-[#252526] p-8">
          <h2 className="flex items-center gap-2 text-3xl font-bold">
            <Zap className="text-[#A3FF12]" size={26} /> How Scoring Works
          </h2>
          <p className="mt-4 text-gray-400">
            Solve problems for points — harder problems pay more. Chain consecutive correct submissions for a
            streak bonus (+{Math.round(streakBonusPercent * 100)}% per streak step, up to the cap); a wrong
            submission resets your streak. Join anytime the arena is live — you'll start at zero, same as everyone else.
          </p>
          <div className="mt-6 flex flex-wrap gap-4">
            <span className="rounded-xl bg-[#1E1E1E] px-5 py-3 text-green-400">Easy — {pointsBase.easy} pts</span>
            <span className="rounded-xl bg-[#1E1E1E] px-5 py-3 text-yellow-400">Medium — {pointsBase.medium} pts</span>
            <span className="rounded-xl bg-[#1E1E1E] px-5 py-3 text-red-400">Hard — {pointsBase.hard} pts</span>
          </div>
        </div>

        {/* Problems */}
        <div className="mt-16 rounded-3xl bg-[#252526] p-8">
          <h2 className="text-3xl font-bold">Tournament Problems</h2>

          {tournament.status === "upcoming" ? (
            <p className="mt-6 text-gray-400">Problems will be revealed once the tournament starts.</p>
          ) : (
            <div className="mt-8 space-y-4">
              {tournament.problems.map((entry, idx) => {
                if (entry.locked) {
                  return (
                    <div
                      key={entry.problem._id}
                      className="flex items-center justify-between rounded-xl bg-[#1E1E1E] p-5 opacity-60"
                    >
                      <div className="flex items-center gap-3">
                        <Lock size={18} className="text-gray-500" />
                        <div>
                          <h3 className="text-xl font-semibold">
                            {String.fromCharCode(65 + idx)}. {entry.problem.title}
                          </h3>
                          <p className="mt-2 text-gray-500">{formatUnlocksIn(entry.unlocksAt)}</p>
                        </div>
                      </div>
                    </div>
                  );
                }
                return (
                  <Link
                    key={entry.problem._id}
                    to={`/tournaments/${slug}/arena?problem=${entry.problem.slug}`}
                    className="flex items-center justify-between rounded-xl bg-[#1E1E1E] p-5 transition hover:bg-[#242424]"
                  >
                    <div>
                      <h3 className="text-xl font-semibold">
                        {String.fromCharCode(65 + idx)}. {entry.problem.title}
                      </h3>
                      <p className="mt-2 text-gray-400">{entry.problem.difficulty}</p>
                    </div>
                    <ArrowRight className="text-[#A3FF12]" />
                  </Link>
                );
              })}
            </div>
          )}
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
                      <span>{row.solvedCount ?? row.problemsSolved ?? 0} solved</span>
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
