import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { Clock, Trophy, ArrowLeft, Loader2, AlertTriangle, LogOut, Radio, Eye } from "lucide-react";
import toast from "react-hot-toast";
import { ExecutionProvider } from "../../context/ExecutionContext";
import BattleHeader from "../../components/battle/BattleHeader";
import EditorHeader from "../../components/workspace/EditorHeader";
import ProblemPanel from "../../components/workspace/ProblemPanel";
import CodeEditor from "../../components/workspace/CodeEditor";
import ConsolePanel from "../../components/workspace/ConsolePanel";
import TournamentLeaderboard from "../../components/tournament/TournamentLeaderboard";
import { getTournamentBySlug, getTournamentActiveMatches } from "../../api/tournament";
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

  const minutes = Math.floor(remaining / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);
  return { remaining, label: `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}` };
}

function TournamentArena() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [tournament, setTournament] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [leaderboard, setLeaderboard] = useState([]);
  const [leaderboardCollapsed, setLeaderboardCollapsed] = useState(false);

  // 'waiting' — idle in the pool, or 'in_match' — actively dueling.
  const [viewState, setViewState] = useState("waiting");
  const [matchRoom, setMatchRoom] = useState(null);
  const [myPassedScore, setMyPassedScore] = useState(0);
  const [rivalPassedScore, setRivalPassedScore] = useState(0);
  const [matchTime, setMatchTime] = useState(0);
  const [showExitModal, setShowExitModal] = useState(false);
  const [liveMatches, setLiveMatches] = useState([]);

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
  const matchDurationSeconds = tournament?.settings?.matchDurationSeconds || 300;

  const isPlayer1 = useMemo(() => {
    if (!matchRoom) return true;
    return currentUserId === String(matchRoom.player1?.userId);
  }, [matchRoom, currentUserId]);

  const coreMe = matchRoom ? (isPlayer1 ? matchRoom.player1 : matchRoom.player2) : null;
  const coreRival = matchRoom ? (isPlayer1 ? matchRoom.player2 : matchRoom.player1) : null;

  const enterMatch = (room) => {
    setMatchRoom(room);
    setViewState("in_match");
    const mine = currentUserId === String(room.player1?.userId) ? room.player1 : room.player2;
    const rival = currentUserId === String(room.player1?.userId) ? room.player2 : room.player1;
    setMyPassedScore(mine?.passedCases || 0);
    setRivalPassedScore(rival?.passedCases || 0);
    const elapsed = Math.floor((Date.now() - room.startTime) / 1000);
    setMatchTime(Math.max(0, matchDurationSeconds - elapsed));
  };

  // Ref so the match_ended handler (registered once per tournamentId) always
  // reads the latest matchRoom without needing to re-subscribe on every
  // pairing.
  const matchRoomRef = useRef(matchRoom);
  useEffect(() => {
    matchRoomRef.current = matchRoom;
  }, [matchRoom]);

  // Socket wiring — join the tournament's continuous-matchmaking pool and
  // react to pairing/result events. Mirrors BattleRoom.jsx's listen/cleanup
  // shape, just scoped to "arena_<id>" instead of a single fixed room.
  useEffect(() => {
    if (!tournamentId || !socket) return;

    if (!socket.connected) socket.connect();
    socket.emit("join_arena", { tournamentId });

    const handleArenaSync = ({ leaderboard: snapshot, myStatus, myRoom }) => {
      setLeaderboard(snapshot || []);
      if (myStatus === "in_match" && myRoom) {
        enterMatch(myRoom);
      }
    };
    const handleLeaderboardUpdated = ({ leaderboard: snapshot }) => {
      setLeaderboard(snapshot || []);
    };
    const handleTournamentMatchFound = (room) => {
      toast.success(`Paired vs ${currentUserId === String(room.player1?.userId) ? room.player2.username : room.player1.username}!`);
      enterMatch(room);
    };
    const handleMatchEnded = (payload) => {
      if (payload.roomId !== matchRoomRef.current?.roomId) return;
      const verdict = payload.verdict === "Draw"
        ? "Draw"
        : currentUserId === String(payload.winnerId) ? "Victory" : "Defeat";
      const icon = verdict === "Victory" ? "🏆" : verdict === "Draw" ? "🤝" : "💥";
      toast(`${icon} ${verdict} — back in the pool, finding your next opponent...`);
      setMatchRoom(null);
      setViewState("waiting");
    };
    const handleArenaEnded = () => {
      toast.success("Tournament has ended!");
      navigate(`/tournaments/${slug}`);
    };
    const handleArenaSyncError = ({ message }) => {
      toast.error(message || "Couldn't join the arena.");
    };

    socket.on("arena_sync", handleArenaSync);
    socket.on("leaderboard_updated", handleLeaderboardUpdated);
    socket.on("tournament_match_found", handleTournamentMatchFound);
    socket.on("match_ended", handleMatchEnded);
    socket.on("arena_ended", handleArenaEnded);
    socket.on("arena_sync_error", handleArenaSyncError);

    return () => {
      socket.off("arena_sync", handleArenaSync);
      socket.off("leaderboard_updated", handleLeaderboardUpdated);
      socket.off("tournament_match_found", handleTournamentMatchFound);
      socket.off("match_ended", handleMatchEnded);
      socket.off("arena_ended", handleArenaEnded);
      socket.off("arena_sync_error", handleArenaSyncError);
      socket.emit("leave_arena", { tournamentId });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tournamentId, socket, navigate, slug, currentUserId]);

  // In-match countdown, mirrors BattleRoom.jsx's clock loop.
  useEffect(() => {
    if (viewState !== "in_match" || !matchRoom) return;
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - matchRoom.startTime) / 1000);
      setMatchTime(Math.max(0, matchDurationSeconds - elapsed));
    }, 1000);
    return () => clearInterval(timer);
  }, [viewState, matchRoom, matchDurationSeconds]);

  useEffect(() => {
    if (!socket || viewState !== "in_match" || !matchRoom) return;
    const handleProgressUpdate = ({ player1Passed, player2Passed }) => {
      setMyPassedScore(isPlayer1 ? player1Passed : player2Passed);
      setRivalPassedScore(isPlayer1 ? player2Passed : player1Passed);
    };
    socket.on("opponent_progress_updated", handleProgressUpdate);
    return () => socket.off("opponent_progress_updated", handleProgressUpdate);
  }, [socket, viewState, matchRoom, isPlayer1]);

  // While idle in the pool, poll for other duels in this tournament so
  // waiting players have something to watch instead of a blank spinner.
  useEffect(() => {
    if (!slug || viewState !== "waiting") return;
    let cancelled = false;
    const fetchActive = async () => {
      try {
        const res = await getTournamentActiveMatches(slug);
        if (!cancelled) setLiveMatches(res?.data || []);
      } catch {
        // best-effort — leave the previous list in place
      }
    };
    fetchActive();
    const interval = setInterval(fetchActive, 10000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [slug, viewState]);

  const arenaCountdown = useCountdown(tournament?.endTime);

  const myLeaderboardRow = leaderboard.find((row) => String(row.userId) === currentUserId);

  const handleConfirmForfeit = () => {
    if (socket && matchRoom) {
      socket.emit("forfeit_match", { roomId: matchRoom.roomId });
    }
    setShowExitModal(false);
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
      {viewState === "in_match" && matchRoom ? (
        <BattleHeader
          opponentName={coreRival?.username || "Opponent"}
          opponentRating={coreRival?.rating || 1200}
          myRating={coreMe?.rating || 1200}
          totalCases={matchRoom.problem?.testCasesCount || matchRoom.problem?.testCases?.length || 1}
          passedCases={myPassedScore}
          opponentPassed={rivalPassedScore}
          overrideTimeLeft={matchTime}
          onLeaveClick={() => setShowExitModal(true)}
        />
      ) : (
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
              {myLeaderboardRow && (
                <p className="mt-1 text-sm text-gray-400">
                  Score: <span className="text-[#A3FF12] font-bold">{myLeaderboardRow.score}</span>
                  {" · "}{myLeaderboardRow.wins}W-{myLeaderboardRow.draws}D-{myLeaderboardRow.losses}L
                </p>
              )}
            </div>
          </div>

          <div className={`flex items-center gap-3 rounded-xl px-5 py-3 ${arenaCountdown.remaining === 0 ? "bg-red-500/10 text-red-400" : "bg-[#1E1E1E]"}`}>
            <Clock className="text-[#A3FF12]" size={18} />
            <span className="font-mono text-xl font-bold tabular-nums">
              {arenaCountdown.remaining === 0 ? "TOURNAMENT OVER" : arenaCountdown.label}
            </span>
          </div>
        </div>
      )}

      <div className="grid flex-1 min-h-0 grid-cols-1 lg:grid-cols-[1fr_260px]">
        {viewState === "in_match" && matchRoom ? (
          <ExecutionProvider key={matchRoom.roomId}>
            <div className="grid flex-1 min-h-0 grid-cols-1 lg:grid-cols-2">
              <div className="overflow-y-auto border-r border-white/5 h-full min-w-0 bg-[#141414]">
                <ProblemPanel problemData={matchRoom.problem} />
              </div>
              <div className="flex flex-col h-full overflow-hidden min-w-0 bg-[#1e1e1e]">
                <EditorHeader
                  problemSlug={matchRoom.problem?.slug}
                  isBattleMode
                  roomId={matchRoom.roomId}
                  backPath={`/tournaments/${slug}`}
                />
                <div className="flex-1 min-h-0 w-full overflow-hidden">
                  <CodeEditor isBattleMode problemData={matchRoom.problem} />
                </div>
                <div className="h-[240px] min-h-0 w-full overflow-hidden flex flex-col bg-[#141414] border-t border-white/5">
                  <ConsolePanel isBattleMode problemData={matchRoom.problem} />
                </div>
              </div>
            </div>
          </ExecutionProvider>
        ) : (
          <div className="flex flex-col items-center gap-8 overflow-y-auto px-6 py-12 text-center">
            <div className="flex flex-col items-center gap-4">
              <Loader2 size={40} className="animate-spin text-[#A3FF12]" />
              <p className="text-lg font-bold">Waiting for an opponent...</p>
              <p className="text-sm text-gray-500 max-w-sm">
                You'll be paired automatically the moment another player is free. Keep this tab open.
              </p>
            </div>

            {liveMatches.length > 0 && (
              <div className="w-full max-w-md rounded-2xl border border-white/5 bg-[#141414]/40 p-5 text-left">
                <h2 className="flex items-center gap-2 text-xs font-bold tracking-widest text-gray-400 uppercase mb-4">
                  <Radio size={12} className="text-red-400 animate-pulse" /> Live in This Arena
                </h2>
                <div className="space-y-2.5">
                  {liveMatches.map((match) => (
                    <button
                      key={match.roomId}
                      onClick={() => navigate(`/battle/spectate/${match.roomId}`)}
                      className="w-full flex items-center justify-between p-3 rounded-xl border border-white/5 bg-[#1E1E1E]/60 hover:border-[#A3FF12]/30 transition text-left"
                    >
                      <div>
                        <p className="text-sm font-bold text-white">
                          {match.player1?.username} <span className="text-gray-600">vs</span> {match.player2?.username}
                        </p>
                        <p className="text-[10px] font-mono text-gray-500 uppercase tracking-wider mt-0.5">
                          {match.problemTitle}
                        </p>
                      </div>
                      <span className="flex items-center gap-1.5 text-[10px] font-bold text-[#A3FF12] uppercase tracking-wide shrink-0 ml-3">
                        <Eye size={12} /> Watch
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="hidden lg:block border-l border-white/10 min-h-0">
          <TournamentLeaderboard
            leaderboard={leaderboard}
            currentUserId={currentUserId}
            collapsed={leaderboardCollapsed}
            onToggle={() => setLeaderboardCollapsed((c) => !c)}
          />
        </div>
      </div>

      {showExitModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
          onClick={() => setShowExitModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-white/10 bg-[#141414] p-8 text-center shadow-2xl space-y-6"
          >
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-500/10 text-red-400 border border-red-500/20">
              <AlertTriangle size={32} />
            </div>
            <div className="space-y-2">
              <h3 className="text-2xl font-black uppercase tracking-tight text-white">Forfeit This Match?</h3>
              <p className="text-xs text-gray-400 leading-relaxed max-w-xs mx-auto">
                Your opponent wins this round, but you'll stay in the tournament and get paired again.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                onClick={() => setShowExitModal(false)}
                className="rounded-xl border border-white/10 bg-[#1E1E1E] py-3.5 text-xs font-bold text-white transition hover:bg-white/10 uppercase tracking-wider"
              >
                Keep Playing
              </button>
              <button
                onClick={handleConfirmForfeit}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-500 py-3.5 text-xs font-bold text-white transition hover:bg-red-600 uppercase tracking-wider"
              >
                <LogOut size={14} /> Confirm Forfeit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default TournamentArena;
