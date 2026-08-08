import { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, XCircle, Shield, Globe, Clock } from "lucide-react";
import { useBattleSocket } from "../../context/SocketContext";
import { useAuth } from "../../context/AuthContext";

const SEARCH_TIMEOUT_LIMIT = 45; // Auto timeout after 45 seconds

function BattleQueue() {
  const [seconds, setSeconds] = useState(0);
  const [timeoutMessage, setTimeoutMessage] = useState("");
  const navigate = useNavigate();
  const timerRef = useRef(null);
  const { socket } = useBattleSocket();
  const { user } = useAuth();

  const userRating = user?.rating || 1200;
  const currentUserId = String(user?.id || user?._id || "");
  const username = user?.username || "Anonymous Coder";

  useEffect(() => {
    if (!socket.connected) socket.connect();

    socket.emit("join_queue", {
      userId: currentUserId,
      username,
      rating: userRating
    });

    // Clock tick & 45-second timeout handler
    timerRef.current = setInterval(() => {
      setSeconds((prev) => {
        if (prev >= SEARCH_TIMEOUT_LIMIT) {
          clearInterval(timerRef.current);
          socket.emit("leave_queue", { userId: currentUserId });
          setTimeoutMessage("No opponent found in range. Please try again.");
          setTimeout(() => navigate("/battle"), 2500);
          return prev;
        }
        return prev + 1;
      });
    }, 1000);

    const handleMatchFound = (roomPayload) => {
      // Client guard against self-matching
      if (String(roomPayload.player1.userId) === String(roomPayload.player2.userId)) {
        console.warn("Self-match payload ignored on client side.");
        return;
      }

      if (timerRef.current) clearInterval(timerRef.current);
      sessionStorage.setItem("activeMatchRoom", JSON.stringify(roomPayload));
      navigate("/battle/found");
    };

    socket.on("match_found", handleMatchFound);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      socket.off("match_found", handleMatchFound);
    };
  }, [navigate, currentUserId, userRating, username, socket]);

  const handleCancel = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    socket.emit("leave_queue", { userId: currentUserId });
    navigate("/battle");
  };

  return (
    <div className="min-h-[calc(100vh-80px)] bg-[#1E1E1E] flex items-center justify-center px-6 text-white">
      <div className="w-full max-w-2xl rounded-3xl border border-white/5 bg-[#141414] p-8 md:p-12 text-center shadow-2xl relative overflow-hidden">
        
        {/* Radar Animation */}
        <div className="relative flex items-center justify-center h-24 w-24 mx-auto">
          <div className="absolute inset-0 rounded-full bg-[#A3FF12]/10 animate-ping duration-1000" />
          <div className="absolute h-16 w-16 rounded-full bg-[#A3FF12]/5 border border-[#A3FF12]/20 animate-pulse" />
          <Loader2 size={44} className="animate-spin text-[#A3FF12] relative z-10" />
        </div>

        <h1 className="mt-8 text-3xl font-black tracking-tight uppercase">
          SEARCHING FOR <span className="text-[#A3FF12]">OPPONENT</span>...
        </h1>
        <p className="mt-3 text-sm text-gray-500 max-w-md mx-auto">
          Matching you with the closest-rated opponent available — the search widens the longer you wait.
        </p>

        {/* Real-Time Parameter Counters */}
        <div className="mt-10 grid gap-4 grid-cols-1 sm:grid-cols-3">
          <div className="rounded-xl border border-white/5 bg-[#1E1E1E] p-4 flex flex-col justify-center">
            <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest flex items-center gap-1 mx-auto">
              <Shield size={12} className="text-[#A3FF12]" /> Your Rating
            </p>
            <h2 className="mt-2 text-2xl font-black text-[#A3FF12] font-mono">{userRating}</h2>
          </div>

          <div className="rounded-xl border border-white/5 bg-[#1E1E1E] p-4 flex flex-col justify-center">
            <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest flex items-center gap-1 mx-auto">
              <Globe size={12} className="text-gray-400" /> Starting Range
            </p>
            <h2 className="mt-2 text-2xl font-black text-white font-mono">±100 Elo</h2>
          </div>

          <div className="rounded-xl border border-white/5 bg-[#1E1E1E] p-4 flex flex-col justify-center">
            <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest flex items-center gap-1 mx-auto">
              <Clock size={12} className="text-gray-400" /> Search Time
            </p>
            <h2 className="mt-2 text-2xl font-black text-white font-mono">{seconds}s / {SEARCH_TIMEOUT_LIMIT}s</h2>
          </div>
        </div>

        {timeoutMessage && (
          <div className="mt-6 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-xs font-bold text-red-400 animate-bounce">
            {timeoutMessage}
          </div>
        )}

        {/* Progress Bar */}
        <div className="mt-10 space-y-2">
          <div className="h-1.5 w-full bg-[#1E1E1E] border border-white/5 rounded-full overflow-hidden">
            <div 
              className="h-full rounded-full bg-[#A3FF12] transition-all duration-1000"
              style={{ width: `${(seconds / SEARCH_TIMEOUT_LIMIT) * 100}%` }}
            />
          </div>
          <p className="text-[11px] font-semibold text-gray-600 uppercase tracking-wider">
            Awaiting cluster confirmation link hooks...
          </p>
        </div>

        <button 
          onClick={handleCancel}
          className="mt-10 inline-flex items-center gap-2 rounded-xl border border-white/10 px-5 py-3 text-xs font-bold text-red-400 transition hover:bg-red-500/10 hover:border-red-500/20"
        >
          <XCircle size={14} /> Cancel Search Match
        </button>

        <div className="absolute -left-16 -bottom-16 h-48 w-48 rounded-full bg-[#A3FF12]/5 blur-3xl pointer-events-none" />
      </div>
    </div>
  );
}

export default BattleQueue;