import { ArrowLeft, Play, RotateCcw, Upload } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useContext, useEffect, useState } from "react";
import toast from "react-hot-toast";
import ExecutionContext from "../../context/ExecutionContext";
import { submitSolution } from "../../api/submission";
import api from "../../api/axios";
import { useBattleSocket } from "../../context/SocketContext";
import { useAuth } from "../../context/AuthContext";

function EditorHeader({ problemSlug, isBattleMode, roomId, tournamentId, onArenaAward }) {
  const { run, loading, code, language, reset } = useContext(ExecutionContext);
  const [sampleTestCase, setSampleTestCase] = useState("");
  const navigate = useNavigate();
  const { socket } = useBattleSocket();
  const { isAuthenticated } = useAuth();

  // Dynamically sync and hold the active sample test case from MongoDB Atlas
  useEffect(() => {
    let cancelled = false;
    const fetchSample = async () => {
      if (!problemSlug) return;
      try {
        const res = await api.get(`/problems/${problemSlug}`);
        if (cancelled) return;
        const problemData = res.data?.data || res.data;
        if (problemData) {
          if (problemData.examples && problemData.examples.length > 0) {
            setSampleTestCase(problemData.examples[0].input || "");
          } else {
            setSampleTestCase(problemData.example || "");
          }
        }
      } catch (err) {
        console.error("Failed to fetch sample testcase inside head context:", err);
      }
    };
    fetchSample();
    return () => {
      cancelled = true;
    };
  }, [problemSlug]);

  const handleRun = async () => {
    try {
      console.log("🚀 Dispatching run wrapper with dynamic stdin:", sampleTestCase);
      await run({ stdin: sampleTestCase, problemSlug });
    } catch (err) {
      toast.error("Execution failed: " + (err.response?.data?.message || err.message));
    }
  };

  const handleSubmit = async () => {
    if (!isAuthenticated) {
      toast.error("You need to be logged in to submit.");
      return;
    }

    try {
      const res = await submitSolution({
        problemId: problemSlug,
        language,
        sourceCode: code,
        ...(tournamentId ? { tournamentId } : {}),
      });

      if (res) {
        const verdict = res.verdict || res.data?.verdict;

        if (isBattleMode && verdict === "Accepted") {
          // 🟢 MULTIPLAYER INTERCEPT GATE: Tell the socket orchestra this room has a clear winner
          // (the server identifies the submitter from the authenticated socket, not this payload)
          socket.emit("submit_success", {
            roomId,
            runtime: res.time || res.run?.time || "74 ms",
            memory: res.memory || res.run?.memory || "14.8 MB"
          });
        } else if (tournamentId) {
          // Arena scoring is fully server-driven — no socket emit needed
          // here, the server already broadcast leaderboard_updated. Just
          // surface the immediate result from the REST response.
          if (res.awardedPoints > 0) {
            toast.success(`+${res.awardedPoints} pts${res.tournamentStreak > 1 ? ` (streak x${res.tournamentStreak})` : ""}`);
            onArenaAward?.(problemSlug);
          } else if (verdict === "Accepted") {
            toast.success("Already solved — no extra points, but nice consistency check.");
          } else {
            toast.error(`Submission result: ${verdict || "Unknown"}`);
          }
        } else {
          // 🔵 STANDARD SINGLE-PLAYER POPUP: Default practice view notification
          if (verdict === "Accepted") {
            toast.success(`Accepted! ${verdict}`);
          } else {
            toast.error(`Submission result: ${verdict || "Unknown"}`);
          }
        }
      }
    } catch (err) {
      toast.error("Submit failed: " + (err.response?.data?.message || err.message));
    }
  };

  // Adjust routing path if user decides to quit mid-battle
  const backRoutePath = isBattleMode ? "/battle" : "/problems";

  return (
    <div className="flex items-center justify-between border-b border-white/10 bg-[#252526] px-6 py-4 select-none">
      <div className="flex items-center gap-4">
        <Link to={backRoutePath} className="rounded-lg p-2 transition hover:bg-white/10">
          <ArrowLeft size={20} className="text-white" />
        </Link>
        <div>
          <h2 className="text-xl font-bold uppercase tracking-tight text-white sm:text-2xl font-['Sora']">
            {problemSlug ? problemSlug.replace(/-/g, " ") : "Code Arena"}
          </h2>
          <p className="text-xs font-semibold tracking-wider text-gray-500 uppercase mt-0.5">
            {isBattleMode ? "🔴 Ranked Multi-Player Match" : "⚡ Single-Player Practice"}
          </p>
        </div>
      </div>

      <div className="flex gap-3">
        <button 
          onClick={handleRun} 
          disabled={loading} 
          className="flex items-center gap-2 rounded-lg border border-[#A3FF12] px-5 py-2 text-[#A3FF12] font-semibold text-sm transition hover:bg-[#A3FF12] hover:text-black disabled:opacity-50 active:scale-[0.98]"
        >
          <Play size={16} />
          {loading ? "Running..." : "Run"}
        </button>

        <button onClick={reset} className="flex items-center gap-2 rounded-lg border border-white/5 bg-white/5 px-5 py-2 text-gray-300 font-semibold text-sm transition hover:bg-white/10 hover:text-white active:scale-[0.98]">
          <RotateCcw size={16} /> Reset
        </button>

        <button onClick={handleSubmit} className="flex items-center gap-2 rounded-lg bg-[#A3FF12] px-5 py-2 font-black text-sm text-black transition hover:brightness-110 active:scale-[0.97] uppercase tracking-wide shadow-[0_0_15px_rgba(163,255,18,0.15)]">
          <Upload size={16} /> Submit
        </button>
      </div>
    </div>
  );
}

export default EditorHeader;