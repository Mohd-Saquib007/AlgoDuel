import { Trophy, Frown, RotateCcw, Home, Activity, Zap, Cpu, Clock, AlertOctagon } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

function BattleResult() {
  const { user } = useAuth();
  const summary = JSON.parse(sessionStorage.getItem("battleOutcomeSummary") || "{}");
  const localUser = user || {};

  const verdict = summary.verdict || (summary.winnerId === localUser._id ? "Victory" : "Defeat");
  const isWin = verdict === "Victory";
  const isDraw = verdict === "Draw";

  const rivalName = summary.loserName && summary.winnerName 
    ? (localUser.username === summary.winnerName ? summary.loserName : summary.winnerName)
    : "Opponent";

  const currentRating = localUser.rating || 1200;
  const ratingDelta = summary.ratingChange ?? 0;
  const oldRating = isWin ? currentRating - ratingDelta : currentRating + ratingDelta;

  return (
    <div className="min-h-[calc(100vh-80px)] bg-[#1E1E1E] flex items-center justify-center px-6 text-white py-12">
      <div className="w-full max-w-3xl rounded-3xl border border-white/5 bg-[#141414] p-8 md:p-12 shadow-2xl relative overflow-hidden">
        
        {/* State Header Block */}
        <div className="text-center space-y-4 relative z-10">
          <div className={`inline-flex h-16 w-16 items-center justify-center rounded-2xl border ${
            isWin 
              ? "bg-[#A3FF12]/10 border-[#A3FF12]/20 text-[#A3FF12] shadow-[0_0_20px_rgba(163,255,18,0.1)]" 
              : isDraw
              ? "bg-yellow-500/10 border-yellow-500/20 text-yellow-400 shadow-[0_0_20px_rgba(234,179,8,0.1)]"
              : "bg-red-500/10 border-red-500/20 text-red-400 shadow-[0_0_20px_rgba(239,68,68,0.1)]"
          }`}>
            {isWin ? <Trophy size={32} /> : isDraw ? <AlertOctagon size={32} /> : <Frown size={32} />}
          </div>

          <h1 className={`text-4xl sm:text-5xl font-black tracking-tight uppercase ${
            isWin ? "text-[#A3FF12]" : isDraw ? "text-yellow-400" : "text-red-400"
          }`}>
            {isWin ? "Victory!" : isDraw ? "Match Draw" : "Defeat"}
          </h1>

          <p className="text-sm text-gray-500 max-w-md mx-auto leading-relaxed font-medium">
            {isWin 
              ? `Outstanding compilation sequence. You defeated ${rivalName} in the coding matrix.` 
              : isDraw
              ? `Timer hit 0:00! Neither player solved the problem in time. ELO penalty applied to both.`
              : `Your rival ${rivalName} passed all compiler test instances before your script was completed.`}
          </p>
        </div>

        {/* Dynamic Analytics Data Grid */}
        <div className="mt-12 grid gap-4 sm:grid-cols-2 relative z-10">
          
          <div className="rounded-2xl border border-white/5 bg-[#1E1E1E]/40 p-5 flex items-center gap-4">
            <div className={`p-3 rounded-xl border ${isWin ? "bg-[#A3FF12]/5 border-[#A3FF12]/10 text-[#A3FF12]" : "bg-red-500/5 border-red-500/10 text-red-400"}`}>
              <Activity size={20} />
            </div>
            <div>
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Rating Change</p>
              <h2 className="text-xl font-black text-white font-mono mt-0.5 tracking-tight">
                {oldRating} → {currentRating}
              </h2>
              <p className={`text-xs font-bold font-mono mt-0.5 ${isWin ? "text-green-400" : "text-red-400"}`}>
                {isWin ? `+${ratingDelta}` : `-${ratingDelta}`} Points
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-white/5 bg-[#1E1E1E]/40 p-5 flex items-center gap-4">
            <div className="p-3 rounded-xl border bg-white/5 border-white/5 text-gray-400">
              <Zap size={20} />
            </div>
            <div>
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Problem Verification</p>
              <h2 className="text-xl font-black text-white font-mono mt-0.5 tracking-tight">
                {isWin ? "1 / 1" : "0 / 1"}
              </h2>
              <p className="text-xs font-semibold text-gray-500 mt-0.5 uppercase tracking-wide">
                {isWin ? "Accepted Verdict" : isDraw ? "Expired Match" : "Unfinished Script"}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-white/5 bg-[#1E1E1E]/40 p-5 flex items-center gap-4">
            <div className="p-3 rounded-xl border bg-white/5 border-white/5 text-gray-400">
              <Clock size={20} />
            </div>
            <div>
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Battle Duration</p>
              <h2 className="text-xl font-black text-white font-mono mt-0.5 tracking-tight">
                {summary.duration || "—"}
              </h2>
              <p className="text-xs font-semibold text-gray-500 mt-0.5 uppercase tracking-wide">Elapsed Room Time</p>
            </div>
          </div>

          <div className="rounded-2xl border border-white/5 bg-[#1E1E1E]/40 p-5 flex items-center gap-4">
            <div className="p-3 rounded-xl border bg-white/5 border-white/5 text-gray-400">
              <Cpu size={20} />
            </div>
            <div>
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Compiler Performance</p>
              <h2 className="text-xl font-black text-white font-mono mt-0.5 tracking-tight">
                {isWin ? summary.runtime || "—" : "--"}
              </h2>
              <p className="text-xs font-bold text-gray-500 font-mono mt-0.5 tracking-wide">
                {isWin ? (summary.memory ? `@ ${summary.memory}` : "—") : "No execution logs"}
              </p>
            </div>
          </div>

        </div>

        {/* Action Buttons */}
        <div className="mt-10 flex flex-col gap-4 sm:flex-row relative z-10">
          <Link
            to="/dashboard"
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 py-4 text-sm font-bold text-gray-300 transition hover:bg-white/10 hover:text-white"
          >
            <Home size={16} /> Dashboard Home
          </Link>

          <Link
            to="/battle"
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#A3FF12] py-4 text-sm font-black text-black transition hover:brightness-110 uppercase tracking-wide"
          >
            <RotateCcw size={16} /> Battle Again
          </Link>
        </div>

        <div className={`absolute -right-24 -bottom-24 h-64 w-64 rounded-full blur-3xl opacity-40 pointer-events-none -z-10 ${
          isWin ? "bg-[#A3FF12]" : isDraw ? "bg-yellow-500" : "bg-red-500"
        }`} />
      </div>
    </div>
  );
}

export default BattleResult;