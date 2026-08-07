import { useEffect, useState } from "react";
import { Sword, Users, Radio, Timer, Eye, History } from "lucide-react";
import { useNavigate } from "react-router-dom";
import BattleModeCard from "../../components/battle/BattleModeCard";
import JoinRoomCard from "../../components/battle/JoinRoomCard";
import { getActiveBattles } from "../../api/battle";

function BattleHome() {
  const navigate = useNavigate();
  const [liveBattles, setLiveBattles] = useState([]);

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
            <div className="grid gap-6 md:grid-cols-2">
              <BattleModeCard
                icon={Sword}
                title="Classic Battle"
                description="Enter the competitive rank bracket. Challenge a random opponent with a similar Elo rating."
                buttonText="Find Ranked Match"
                onClick={handleFindMatch}
              />
              <BattleModeCard
                icon={Users}
                title="Private Battle"
                description="Generate an encrypted code session room to direct duel or practice alongside friends."
                buttonText="Create Custom Room"
              />
            </div>
            
            <div className="rounded-2xl border border-white/5 bg-[#141414]/40 p-4">
              <JoinRoomCard />
            </div>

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
                        <p className="text-sm font-bold text-white">
                          {battle.player1?.username} <span className="text-gray-600">vs</span> {battle.player2?.username}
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
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <History size={20} className="text-gray-700" />
              <p className="text-xs text-gray-600 font-medium">
                Your recent duels will show up here after your next battle.
              </p>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}

export default BattleHome;