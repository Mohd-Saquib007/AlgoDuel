import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Eye, Swords, ArrowLeft } from "lucide-react";
import { useBattleSocket } from "../../context/SocketContext";

function ProgressBar({ label, passed, accent }) {
  const pct = Math.min(100, (passed || 0) * 20); // rough visual, out of ~5 test cases
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-gray-400">
        <span>{label}</span>
        <span className={accent}>{passed || 0} passed</span>
      </div>
      <div className="h-2 w-full rounded-full bg-[#1E1E1E] border border-white/5 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${accent === "text-[#A3FF12]" ? "bg-[#A3FF12]" : "bg-cyan-400"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function SpectateBattle() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const { socket } = useBattleSocket();
  const [state, setState] = useState(null);
  const [error, setError] = useState("");
  const [timeLeft, setTimeLeft] = useState(null);

  useEffect(() => {
    if (!socket || !roomId) return;
    if (!socket.connected) socket.connect();

    socket.emit("spectate_room", { roomId });

    const handleRoomSync = (payload) => {
      setState(payload);
      setTimeLeft(payload.timeLeft);
    };
    const handleProgress = ({ player1Passed, player2Passed }) => {
      setState((prev) => prev && ({ ...prev, player1Passed, player2Passed }));
    };
    const handleMatchEnded = (payload) => {
      setError(payload.verdict === "Draw" ? "Match ended in a draw." : `${payload.winnerName || "A player"} won this match.`);
    };
    const handleSpectateError = ({ message }) => setError(message || "This match is no longer live.");

    socket.on("room_sync", handleRoomSync);
    socket.on("opponent_progress_updated", handleProgress);
    socket.on("match_ended", handleMatchEnded);
    socket.on("spectate_error", handleSpectateError);

    return () => {
      socket.off("room_sync", handleRoomSync);
      socket.off("opponent_progress_updated", handleProgress);
      socket.off("match_ended", handleMatchEnded);
      socket.off("spectate_error", handleSpectateError);
    };
  }, [socket, roomId]);

  useEffect(() => {
    const interval = setInterval(() => {
      setTimeLeft((prev) => (prev !== null && prev > 0 ? prev - 1 : prev));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const formatTime = (s) => {
    if (s === null) return "--:--";
    const m = Math.floor(s / 60).toString().padStart(2, "0");
    const sec = (s % 60).toString().padStart(2, "0");
    return `${m}:${sec}`;
  };

  return (
    <div className="min-h-[calc(100vh-80px)] bg-[#1E1E1E] px-6 py-12 text-white">
      <div className="mx-auto max-w-3xl">
        <button
          onClick={() => navigate("/battle")}
          className="mb-8 flex items-center gap-2 text-sm font-semibold text-gray-400 hover:text-white transition"
        >
          <ArrowLeft size={16} /> Back to Battle Hub
        </button>

        <div className="rounded-3xl border border-white/5 bg-[#141414] p-8 md:p-12 shadow-2xl">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#A3FF12]">
            <Eye size={14} /> Spectating
          </div>

          {error ? (
            <p className="mt-6 text-sm text-gray-400">{error}</p>
          ) : !state ? (
            <p className="mt-6 text-sm text-gray-500 animate-pulse">Connecting to live match...</p>
          ) : (
            <>
              <h1 className="mt-3 text-2xl font-black tracking-tight uppercase sm:text-3xl">
                {state.problem?.title || "Live Duel"}
              </h1>
              <p className="mt-1 text-xs font-mono font-bold text-gray-500 uppercase tracking-wider">
                {state.problem?.difficulty || ""}
              </p>

              <div className="mt-8 flex items-center justify-center gap-4">
                <Swords size={20} className="text-gray-600" />
                <div className="text-4xl font-black font-mono tracking-tighter text-[#A3FF12]">
                  {formatTime(timeLeft)}
                </div>
              </div>

              <div className="mt-10 grid gap-6 sm:grid-cols-2">
                <ProgressBar
                  label={state.player1?.username || "Player 1"}
                  passed={state.player1Passed}
                  accent="text-[#A3FF12]"
                />
                <ProgressBar
                  label={state.player2?.username || "Player 2"}
                  passed={state.player2Passed}
                  accent="text-cyan-400"
                />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default SpectateBattle;
