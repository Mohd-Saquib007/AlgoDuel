import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import {
  Calendar,
  Clock,
  Trophy,
  Flag,
  ArrowRight,
} from "lucide-react";
import { getContestBySlug, getContestScoreboard } from "../../api/contest";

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

const STATUS_LABEL = { upcoming: "Upcoming Contest", live: "Live Now", ended: "Contest Ended" };

function ContestDetails() {
  const { slug } = useParams();
  const [contest, setContest] = useState(null);
  const [scoreboard, setScoreboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!slug) return;
    getContestBySlug(slug)
      .then((res) => setContest(res.data))
      .catch(() => setError("Contest not found."))
      .finally(() => setLoading(false));
  }, [slug]);

  useEffect(() => {
    if (!contest || contest.status === "upcoming") return;
    getContestScoreboard(slug)
      .then((res) => setScoreboard(res.data || []))
      .catch(() => {});
  }, [contest, slug]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#1E1E1E] text-white">
        <div className="animate-pulse text-gray-500">Loading contest...</div>
      </div>
    );
  }

  if (error || !contest) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#1E1E1E] text-white">
        <p className="text-red-400">{error || "Contest not found."}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#1E1E1E] text-white">
      <div className="mx-auto max-w-7xl px-6 py-10">
        <span className="rounded-full bg-[#A3FF12]/10 px-4 py-2 text-[#A3FF12]">
          {STATUS_LABEL[contest.status]}
        </span>

        <h1 className="mt-6 text-5xl font-bold">{contest.title}</h1>

        {contest.description && (
          <p className="mt-4 max-w-3xl text-lg text-gray-400">{contest.description}</p>
        )}

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          <div className="rounded-2xl bg-[#252526] p-6">
            <Calendar className="text-[#A3FF12]" />
            <p className="mt-4 text-gray-400">Starts</p>
            <h3 className="mt-2 text-xl font-bold">{formatDate(contest.startTime)}</h3>
          </div>

          <div className="rounded-2xl bg-[#252526] p-6">
            <Clock className="text-[#A3FF12]" />
            <p className="mt-4 text-gray-400">Duration</p>
            <h3 className="mt-2 text-xl font-bold">{formatDuration(contest.startTime, contest.endTime)}</h3>
          </div>

          <div className="rounded-2xl bg-[#252526] p-6">
            <Flag className="text-[#A3FF12]" />
            <p className="mt-4 text-gray-400">Problems</p>
            <h3 className="mt-2 text-xl font-bold">{contest.problems?.length ?? "—"}</h3>
          </div>
        </div>

        {/* Problems */}
        <div className="mt-16 rounded-3xl bg-[#252526] p-8">
          <h2 className="text-3xl font-bold">Contest Problems</h2>

          {contest.status === "upcoming" ? (
            <p className="mt-6 text-gray-400">Problems will be revealed once the contest starts.</p>
          ) : (
            <div className="mt-8 space-y-4">
              {contest.problems.map((entry, idx) => (
                <Link
                  key={entry.problem._id}
                  to={`/contests/${slug}/workspace?problem=${entry.problem.slug}`}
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
              ))}
            </div>
          )}
        </div>

        {/* Scoreboard */}
        {contest.status !== "upcoming" && (
          <div className="mt-16 rounded-3xl bg-[#252526] p-8">
            <h2 className="flex items-center gap-2 text-3xl font-bold">
              <Trophy className="text-[#A3FF12]" size={26} /> Scoreboard
            </h2>

            {scoreboard.length === 0 ? (
              <p className="mt-6 text-gray-400">No one has solved a problem yet — be the first.</p>
            ) : (
              <div className="mt-6 space-y-2">
                {scoreboard.map((row) => (
                  <div
                    key={row.userId}
                    className="flex items-center justify-between rounded-xl bg-[#1E1E1E] px-5 py-3"
                  >
                    <div className="flex items-center gap-4">
                      <span className="w-8 text-center font-mono text-gray-500">{row.rank}</span>
                      <span className="font-semibold">{row.username}</span>
                    </div>
                    <div className="flex items-center gap-6 text-sm text-gray-400">
                      <span>{row.solvedCount} solved</span>
                      <span className="font-mono">{Math.round(row.totalTimeMs / 60000)}m penalty</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {contest.status !== "upcoming" && (
          <Link
            to={`/contests/${slug}/workspace`}
            className="mt-16 inline-flex rounded-2xl bg-[#A3FF12] px-10 py-4 text-lg font-bold text-black transition hover:scale-105"
          >
            Enter Contest
          </Link>
        )}
      </div>
    </div>
  );
}

export default ContestDetails;
