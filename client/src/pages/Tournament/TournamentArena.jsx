import { useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams, useNavigate, Link } from "react-router-dom";
import { Clock, Trophy, ArrowLeft, Lock, CheckCircle2 } from "lucide-react";
import toast from "react-hot-toast";
import { ExecutionProvider } from "../../context/ExecutionContext";
import EditorHeader from "../../components/workspace/EditorHeader";
import ProblemPanel from "../../components/workspace/ProblemPanel";
import CodeEditor from "../../components/workspace/CodeEditor";
import ConsolePanel from "../../components/workspace/ConsolePanel";
import TournamentLeaderboard from "../../components/tournament/TournamentLeaderboard";
import { getTournamentBySlug } from "../../api/tournament";
import { useBattleSocket } from "../../context/SocketContext";
import { useAuth } from "../../context/AuthContext";

function useCountdown(endTime) {
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    if (!endTime) return;
    setRemaining(Math.max(0, new Date(endTime) - Date.now()));

    const interval = setInterval(() => {
      setRemaining(Math.max(0, new Date(endTime) - Date.now()));
    }, 1000);
    return () => clearInterval(interval);
  }, [endTime]);

  const hours = Math.floor(remaining / 3600000);
  const minutes = Math.floor((remaining % 3600000) / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);
  return { remaining, label: `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}` };
}

function TournamentArena() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tournament, setTournament] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [leaderboard, setLeaderboard] = useState([]);
  const [leaderboardCollapsed, setLeaderboardCollapsed] = useState(false);
  const [solvedIds, setSolvedIds] = useState(() => new Set());

  const { socket } = useBattleSocket();
  const { user } = useAuth();
  const currentUserId = String(user?._id || user?.id || "");

  useEffect(() => {
    if (!slug) return;
    getTournamentBySlug(slug)
      .then((res) => setTournament(res.data))
      .catch(() => setError("Couldn't load this tournament."))
      .finally(() => setLoading(false));
  }, [slug]);

  const tournamentId = tournament?._id;

  // Socket wiring — same reconnect-and-listen shape as BattleRoom.jsx, just
  // scoped to an "arena_<id>" room instead of a 1v1 battle room.
  useEffect(() => {
    if (!tournamentId || !socket) return;

    if (!socket.connected) socket.connect();
    socket.emit("join_arena", { tournamentId });

    const handleArenaSync = ({ leaderboard: snapshot }) => {
      setLeaderboard(snapshot || []);
    };
    const handleLeaderboardUpdated = ({ leaderboard: snapshot }) => {
      setLeaderboard(snapshot || []);
    };
    const handleArenaEnded = () => {
      toast.success("Tournament has ended!");
      navigate(`/tournaments/${slug}`);
    };

    socket.on("arena_sync", handleArenaSync);
    socket.on("leaderboard_updated", handleLeaderboardUpdated);
    socket.on("arena_ended", handleArenaEnded);

    return () => {
      socket.off("arena_sync", handleArenaSync);
      socket.off("leaderboard_updated", handleLeaderboardUpdated);
      socket.off("arena_ended", handleArenaEnded);
      socket.emit("leave_arena", { tournamentId });
    };
  }, [tournamentId, socket, navigate, slug]);

  const activeSlug = searchParams.get("problem") || tournament?.problems?.find((p) => !p.locked)?.problem?.slug;
  const countdown = useCountdown(tournament?.endTime);

  const sortedProblems = useMemo(
    () => (tournament?.problems ? [...tournament.problems].sort((a, b) => a.order - b.order) : []),
    [tournament]
  );

  const activeIndex = useMemo(
    () => sortedProblems.findIndex((p) => p.problem?.slug === activeSlug),
    [sortedProblems, activeSlug]
  );

  // Award toast lives here (not just EditorHeader) so it can also mark the
  // problem solved in the sidebar without threading tournament state deeper.
  const handleAwarded = (problemSlugSolved) => {
    const entry = sortedProblems.find((p) => p.problem?.slug === problemSlugSolved);
    if (entry) setSolvedIds((prev) => new Set(prev).add(String(entry.problem._id)));
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#1E1E1E] text-white">
        <div className="animate-pulse text-gray-500">Loading arena...</div>
      </div>
    );
  }

  if (error || !tournament) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 bg-[#1E1E1E] text-white">
        <p className="text-red-400">{error || "Tournament not found."}</p>
        <Link to="/tournaments" className="flex items-center gap-2 text-[#A3FF12] hover:underline">
          <ArrowLeft size={16} /> Back to Tournaments
        </Link>
      </div>
    );
  }

  if (tournament.status !== "live") {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 bg-[#1E1E1E] text-white text-center px-6">
        <Trophy size={28} className="text-[#A3FF12]" />
        <p className="text-xl font-bold">
          {tournament.status === "upcoming" ? "This arena hasn't started yet." : "This arena has ended."}
        </p>
        <Link to={`/tournaments/${slug}`} className="text-[#A3FF12] hover:underline">Back to tournament details</Link>
      </div>
    );
  }

  return (
    <div className="h-screen bg-[#1E1E1E] text-white flex flex-col overflow-hidden">
      {/* Arena Header */}
      <div className="flex items-center justify-between border-b border-white/10 bg-[#252526] px-6 py-4">
        <div className="flex items-center gap-3">
          <Link to={`/tournaments/${slug}`} className="rounded-lg p-2 transition hover:bg-white/10">
            <ArrowLeft size={20} />
          </Link>
          <div>
            <div className="flex items-center gap-3">
              <Trophy size={22} className="text-[#A3FF12]" />
              <h1 className="text-xl font-bold">{tournament.title}</h1>
            </div>
            <p className="mt-1 text-sm text-gray-400">
              Problem {activeIndex >= 0 ? String.fromCharCode(65 + activeIndex) : "?"} of {sortedProblems.length}
            </p>
          </div>
        </div>

        <div className={`flex items-center gap-3 rounded-xl px-5 py-3 ${countdown.remaining === 0 ? "bg-red-500/10 text-red-400" : "bg-[#1E1E1E]"}`}>
          <Clock className="text-[#A3FF12]" size={18} />
          <span className="font-mono text-xl font-bold tabular-nums">
            {countdown.remaining === 0 ? "TIME UP" : countdown.label}
          </span>
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid flex-1 min-h-0 grid-cols-1 lg:grid-cols-[200px_1fr_1fr_260px]">
        {/* Problem Sidebar */}
        <div className="hidden border-r border-white/10 bg-[#252526] p-5 lg:block overflow-y-auto">
          <h2 className="mb-6 text-sm font-bold uppercase tracking-widest text-gray-400">Problems</h2>
          <div className="space-y-2">
            {sortedProblems.map((entry, index) => {
              const solved = solvedIds.has(String(entry.problem._id));
              if (entry.locked) {
                return (
                  <div
                    key={entry.problem._id}
                    className="flex w-full items-center justify-between rounded-xl bg-[#1E1E1E] px-4 py-3 text-left text-sm font-semibold text-gray-600"
                  >
                    <span><Lock size={13} className="inline mr-2" />{String.fromCharCode(65 + index)}</span>
                  </div>
                );
              }
              return (
                <button
                  key={entry.problem._id}
                  onClick={() => setSearchParams({ problem: entry.problem.slug })}
                  className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-left text-sm font-semibold transition ${
                    entry.problem.slug === activeSlug ? "bg-[#A3FF12] text-black" : "bg-[#1E1E1E] hover:bg-[#303030] text-gray-300"
                  }`}
                >
                  <span>
                    {solved && <CheckCircle2 size={13} className="inline mr-2 text-emerald-400" />}
                    {String.fromCharCode(65 + index)}. {entry.problem.title}
                  </span>
                  {entry.points != null && <span className="text-xs opacity-70">{entry.points}</span>}
                </button>
              );
            })}
          </div>
        </div>

        <ExecutionProvider key={activeSlug}>
          <div className="overflow-y-auto border-r border-white/10 min-h-0">
            <ProblemPanel problemSlug={activeSlug} />
          </div>

          <div className="grid grid-rows-[auto_1fr_240px] min-h-0">
            <EditorHeader problemSlug={activeSlug} tournamentId={tournamentId} onArenaAward={handleAwarded} />
            <CodeEditor problemSlug={activeSlug} />
            <ConsolePanel problemSlug={activeSlug} />
          </div>
        </ExecutionProvider>

        {/* Live Leaderboard */}
        <div className="hidden lg:block border-l border-white/10 min-h-0">
          <TournamentLeaderboard
            leaderboard={leaderboard}
            currentUserId={currentUserId}
            collapsed={leaderboardCollapsed}
            onToggle={() => setLeaderboardCollapsed((c) => !c)}
          />
        </div>
      </div>
    </div>
  );
}

export default TournamentArena;
