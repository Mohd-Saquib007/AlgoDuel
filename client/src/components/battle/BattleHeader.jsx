import { Shield, Clock, LogOut, Swords } from "lucide-react";

function BattleHeader({
  opponentName = "Opponent",
  opponentRating = 1200,
  myRating = 1200,
  totalCases = 1,
  passedCases = 0,
  opponentPassed = 0,
  overrideTimeLeft = 900,
  onLeaveClick,
}) {
  const formatTime = (secs) => {
    const safeSecs = Math.max(0, secs || 0);
    const m = Math.floor(safeSecs / 60);
    const s = safeSecs % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const safeTotal = totalCases > 0 ? totalCases : 1;
  const myProgress = Math.min(100, Math.round((passedCases / safeTotal) * 100));
  const opponentProgress = Math.min(100, Math.round((opponentPassed / safeTotal) * 100));

  return (
    <header className="h-16 bg-[#141414]/90 border-b border-white/10 backdrop-blur-md px-6 flex items-center justify-between text-white relative z-40 select-none">
      {/* Left: You Status */}
      <div className="flex items-center gap-4 min-w-[240px]">
        <div className="h-10 w-10 rounded-xl bg-[#A3FF12]/10 border border-[#A3FF12]/30 flex items-center justify-center font-black text-[#A3FF12]">
          YOU
        </div>
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-white uppercase tracking-wider">You</span>
            <span className="text-[10px] font-mono text-[#A3FF12] bg-[#A3FF12]/10 border border-[#A3FF12]/20 px-1.5 py-0.5 rounded">
              {myRating} ELO
            </span>
          </div>
          <div className="w-36 h-1.5 bg-white/5 border border-white/10 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#A3FF12] transition-all duration-500 shadow-[0_0_10px_#A3FF12]"
              style={{ width: `${myProgress}%` }}
            />
          </div>
          <p className="text-[10px] text-gray-400 font-mono">
            {passedCases}/{safeTotal} Test Cases
          </p>
        </div>
      </div>

      {/* Center: Live Timer */}
      <div className="flex items-center gap-4 bg-[#1E1E1E] border border-white/10 px-5 py-1.5 rounded-2xl shadow-xl">
        <Swords size={18} className="text-[#A3FF12] animate-pulse" />
        <div className="flex items-center gap-2 font-mono">
          <Clock size={14} className="text-gray-400" />
          <span className={`text-lg font-black tracking-tight ${overrideTimeLeft < 120 ? "text-red-400 animate-ping" : "text-[#A3FF12]"}`}>
            {formatTime(overrideTimeLeft)}
          </span>
        </div>
      </div>

      {/* Right: Opponent Status */}
      <div className="flex items-center gap-6">
        <div className="flex items-center gap-4 min-w-[240px] justify-end text-right">
          <div className="space-y-1">
            <div className="flex items-center justify-end gap-2">
              <span className="text-[10px] font-mono text-cyan-400 bg-cyan-500/10 border border-cyan-500/20 px-1.5 py-0.5 rounded">
                {opponentRating} ELO
              </span>
              <span className="text-xs font-bold text-white uppercase tracking-wider">
                {opponentName}
              </span>
            </div>
            <div className="w-36 h-1.5 bg-white/5 border border-white/10 rounded-full overflow-hidden ml-auto">
              <div
                className="h-full bg-cyan-400 transition-all duration-500 shadow-[0_0_10px_rgba(6,182,212,0.5)]"
                style={{ width: `${opponentProgress}%` }}
              />
            </div>
            <p className="text-[10px] text-gray-400 font-mono">
              {opponentPassed}/{safeTotal} Test Cases
            </p>
          </div>
          <div className="h-10 w-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center font-black text-cyan-400">
            VS
          </div>
        </div>

        {/* Forfeit Action Trigger */}
        <button
          onClick={onLeaveClick}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-500/20 bg-red-500/10 text-red-400 hover:bg-red-500/20 hover:border-red-500/40 text-xs font-bold transition-all duration-150"
          title="Forfeit Match"
        >
          <LogOut size={14} />
          <span className="hidden md:inline">Forfeit</span>
        </button>
      </div>
    </header>
  );
}

export default BattleHeader;