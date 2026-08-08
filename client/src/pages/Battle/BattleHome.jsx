import { useEffect, useState } from "react";
import { Sword, Radio, Timer, Eye, History, Trophy } from "lucide-react";
import { useNavigate } from "react-router-dom";
import BattleModeCard from "../../components/battle/BattleModeCard";
import { getActiveBattles, getMyBattleHistory } from "../../api/battle";

function BattleHome() {
  const navigate = useNavigate();
  const [liveBattles, setLiveBattles] = useState([]);
  const [recentBattles, setRecentBattles] = useState([]);

  useEffect(() => {
    let cancelled = false;
    const fetchActive = async () => {
      try {
        const data = await getActiveBattles();
        if (!cancelled) setLiveBattles(data?.data || []);
      } catch (err) {
        console.error("Failed to fetch active battles:", err);
      }
    };
    fetchActive();
    const interval = setInterval(fetchActive, 10000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    getMyBattleHistory(5)
      .then((res) => setRecentBattles(res.data || []))
      .catch(() => {});
  }, []);

  const handleFindMatch = () => {
    navigate("/battle/queue");
  };

  return (
    <div className="min-h-screen bg-[#1E1E1E] text-white px-6 py-12">
      <div className="mx-auto max-w-7xl space-y-12">
        
        {/* Banner Section */}
        <div className="relative overflow-hidden rounded-3xl border border-white/5 bg-gradient-to-br from-[#252526] to-[#141414] p-8 md:p-12 shadow-2xl">
          <div className="relative z-10 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#A3FF12]/10 px-3 py-1 text-xs font-semibold text-[#A3FF12] uppercase tracking-wider">
              <Radio size={12} className="animate-pulse" /> Ranked Matchmaking
            </span>
            <h1 className="mt-4 text-4xl font-black tracking-tight sm:text-5xl md:text-6xl uppercase">
              BATTLE.<span className="text-[#A3FF12]">DUEL</span>.WIN
            </h1>
            <p className="mt-4 text-base text-gray-400 leading-relaxed">
              Step into the Arena. Challenge developers worldwide in real-time speed coding duels, wager rating metrics, and climb the leaderboard.
            </p>
          </div>
          
          {/* Live Global Network Metric Badges — real counts, not placeholder numbers */}
          <div className="mt-8 flex flex-wrap gap-4 relative z-10">
            <div className="flex items-center gap-2 rounded-xl border border-white/5 bg-[#141414]/60 px-4 py-2.5 text-xs font-semibold tracking-wide text-gray-300">
              <span className={`h-2 w-2 rounded-full ${liveBattles.length > 0 ? "bg-green-500 animate-ping" : "bg-gray-600"}`} />
              LIVE DUELS: <span className="text-[#A3FF12] font-mono">{liveBattles.length}</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-white/5 bg-[#141414]/60 px-4 py-2.5 text-xs font-semibold tracking-wide text-gray-300">
              <Timer size={14} className="text-gray-400" />
              PLAYERS DUELING: <span className="text-[#A3FF12] font-mono">{liveBattles.length * 2}</span>
            </div>
          </div>
          <div className="absolute -right-10 -top-10 h-64 w-64 rounded-full bg-[#A3FF12]/5 blur-3xl" />
        </div>

        {/* Asymmetrical Battle Modes Grid Layout */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-4 items-start">
          
          {/* Main Select Mode Panel Tiers */}
          <div className="lg:col-span-3 space-y-6">
            <BattleModeCard
              icon={Sword}
              title="Classic Battle"
              description="Enter the competitive rank bracket. Challenge a live opponent, closest available rating first."
              buttonText="Find Ranked Match"
              onClick={handleFindMatch}
            />

            {liveBattles.length > 0 && (
              <div className="rounded-2xl border border-white/5 bg-[#141414]/40 p-6">
                <h2 className="flex items-center gap-2 text-xs font-bold tracking-widest text-gray-400 uppercase mb-4">
                  <Radio size={12} className="text-red-400 animate-pulse" /> Live Duels
                </h2>
                <div className="space-y-2.5">
                  {liveBattles.map((battle) => (
                    <button
                      key={battle.roomId}
                      onClick={() => navigate(`/battle/spectate/${battle.roomId}`)}
                      className="w-full flex items-center justify-between p-3 rounded-xl border border-white/5 bg-[#1E1E1E]/60 hover:border-[#A3FF12]/30 transition text-left"
                    >
                      <div>
                        <p className="flex items-center gap-2 text-sm font-bold text-white">
                          {battle.player1?.username} <span className="text-gray-600">vs</span> {battle.player2?.username}
                          {battle.tournamentId && (
                            <span className="flex items-center gap-1 rounded-md border border-[#A3FF12]/20 bg-[#A3FF12]/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#A3FF12]">
                              <Trophy size={9} /> Tournament
                            </span>
                          )}
                        </p>
                        <p className="text-[10px] font-mono text-gray-500 uppercase tracking-wider mt-0.5">
                          {battle.problemTitle}
                        </p>
                      </div>
                      <span className="flex items-center gap-1.5 text-[10px] font-bold text-[#A3FF12] uppercase tracking-wide">
                        <Eye size={12} /> Watch
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right History Sidebar Widget Panel */}
          <div className="lg:col-span-1 rounded-2xl border border-white/5 bg-[#141414] p-6 shadow-xl">
            <h2 className="text-xs font-bold tracking-widest text-gray-400 uppercase mb-6">
              Recent Combat Log
            </h2>
            {recentBattles.length > 0 ? (
              <div className="space-y-2.5">
                {recentBattles.map((battle) => {
                  const win = battle.verdict === "Victory";
                  const draw = battle.verdict === "Draw";
                  return (
                    <div key={battle._id} className="flex items-center justify-between rounded-xl border border-white/5 bg-[#1E1E1E]/40 p-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-gray-200">vs {battle.opponent}</p>
                        <p className="mt-0.5 truncate text-[10px] text-gray-500">{battle.problemTitle}</p>
                      </div>
                      <span className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-black uppercase tracking-wide ${
                        draw
                          ? "border-white/10 bg-white/5 text-gray-400"
                          : win
                          ? "border-green-500/10 bg-green-500/10 text-green-400"
                          : "border-red-500/10 bg-red-500/10 text-red-400"
                      }`}>
                        {battle.verdict}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 py-10 text-center">
                <History size={20} className="text-gray-700" />
                <p className="text-xs text-gray-600 font-medium">
                  Your recent duels will show up here after your next battle.
                </p>
              </div>
            )}
          </div>

        </div>

      </div>
    </div>
  );
}

export default BattleHome;