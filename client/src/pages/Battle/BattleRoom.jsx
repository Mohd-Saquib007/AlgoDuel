import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, LogOut, Loader2 } from "lucide-react";
import BattleHeader from "../../components/battle/BattleHeader";
import ProblemPanel from "../../components/workspace/ProblemPanel";
import CodeEditor from "../../components/workspace/CodeEditor";
import ConsolePanel from "../../components/workspace/ConsolePanel";
import EditorHeader from "../../components/workspace/EditorHeader";
import { useBattleSocket } from "../../context/SocketContext";
import { useAuth } from "../../context/AuthContext";

function BattleRoom() {
  const navigate = useNavigate();
  const { user } = useAuth();

  // Safely extract context values
  const battleSocketContext = useBattleSocket();
  const socket = battleSocketContext?.socket;
  const leaveRoom = battleSocketContext?.leaveRoom;
  const currentBattleRoom = battleSocketContext?.currentBattleRoom;

  // 1. Memoized Safe Session Parsing (Prevents infinite re-render loop & JSON syntax crashes)
  const roomData = useMemo(() => {
    if (currentBattleRoom) return currentBattleRoom;
    try {
      const raw = sessionStorage.getItem("activeMatchRoom");
      if (!raw || raw === "undefined" || raw === "null") return null;
      return JSON.parse(raw);
    } catch (err) {
      console.error("Error parsing activeMatchRoom:", err);
      return null;
    }
  }, [currentBattleRoom]);

  // 2. Current user, from the auth context (populated from the session cookie)
  const localUser = user || {};

  // 3. Strict User Identity Matching
  const currentUserId = String(localUser._id || localUser.id || "");
  const p1UserId = String(roomData?.player1?.userId || roomData?.player1?.id || "");
  const p2UserId = String(roomData?.player2?.userId || roomData?.player2?.id || "");

  // Only evaluate identity if user ID exists
  const isPlayer1 = useMemo(() => {
    if (!currentUserId || !p1UserId) return true;
    return currentUserId === p1UserId;
  }, [currentUserId, p1UserId]);

  const coreMe = isPlayer1 ? roomData?.player1 : roomData?.player2;
  const coreRival = isPlayer1 ? roomData?.player2 : roomData?.player1;

  const [consoleHeight, setConsoleHeight] = useState(260);
  const [isDragging, setIsDragging] = useState(false);

  // 4. Real-Time Countdown Timer State
  const [matchTime, setMatchTime] = useState(() => {
    if (roomData?.startTime) {
      const elapsed = Math.floor((Date.now() - roomData.startTime) / 1000);
      return Math.max(0, 900 - elapsed);
    }
    return 900;
  });

  const [myPassedScore, setMyPassedScore] = useState(0);
  const [rivalPassedScore, setRivalPassedScore] = useState(0);
  const [showExitModal, setShowExitModal] = useState(false);

  const workspaceRef = useRef(null);
  const cancelForfeitRef = useRef(null);

  // Focus the safe default action when the forfeit dialog opens, and let
  // Escape dismiss it like any other modal.
  useEffect(() => {
    if (!showExitModal) return;
    cancelForfeitRef.current?.focus();

    const handleKeyDown = (e) => {
      if (e.key === "Escape") setShowExitModal(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showExitModal]);

  // Real-Time Clock Interval Loop
  useEffect(() => {
    if (!roomData?.startTime) return;

    const clockTimer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - roomData.startTime) / 1000);
      const remaining = Math.max(0, 900 - elapsed);
      setMatchTime(remaining);

      if (remaining === 0) {
        clearInterval(clockTimer);
      }
    }, 1000);

    return () => clearInterval(clockTimer);
  }, [roomData?.startTime]);

  // Socket Event Listeners & Room Sync
  const activeRoomId = roomData?.roomId || roomData?._id;

  useEffect(() => {
    if (!activeRoomId) {
      console.warn("⚠️ No active match payload found. Routing back to lobby...");
      const timer = setTimeout(() => navigate("/battle"), 1200);
      return () => clearTimeout(timer);
    }

    if (socket && !socket.connected) socket.connect();

    socket?.emit("reconnect_to_room", {
      roomId: activeRoomId,
      userId: currentUserId,
    });

    const handleRoomSync = ({ timeLeft, player1Passed, player2Passed }) => {
      if (timeLeft !== undefined) setMatchTime(timeLeft);
      setMyPassedScore(isPlayer1 ? player1Passed : player2Passed);
      setRivalPassedScore(isPlayer1 ? player2Passed : player1Passed);
    };

    const handleProgressUpdate = ({ player1Passed, player2Passed }) => {
      setMyPassedScore(isPlayer1 ? player1Passed : player2Passed);
      setRivalPassedScore(isPlayer1 ? player2Passed : player1Passed);
    };

    const handleMatchEnded = (endPayload) => {
      const myFinalVerdict = endPayload.verdict === "Draw"
        ? "Draw"
        : currentUserId === String(endPayload.winnerId) ? "Victory" : "Defeat";

      sessionStorage.setItem(
        "battleOutcomeSummary",
        JSON.stringify({ ...endPayload, verdict: myFinalVerdict })
      );

      if (leaveRoom) leaveRoom();
      navigate("/battle/result");
    };

    socket?.on("room_sync", handleRoomSync);
    socket?.on("opponent_progress_updated", handleProgressUpdate);
    socket?.on("match_ended", handleMatchEnded);

    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      socket?.off("room_sync", handleRoomSync);
      socket?.off("opponent_progress_updated", handleProgressUpdate);
      socket?.off("match_ended", handleMatchEnded);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [activeRoomId, currentUserId, isPlayer1, navigate, socket, leaveRoom]);

  // Resizable Console Drag Handle
  const startDragging = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const stopDragging = useCallback(() => {
    setIsDragging(false);
  }, []);

  const onDragging = useCallback(
    (e) => {
      if (!isDragging || !workspaceRef.current) return;
      const workspaceRect = workspaceRef.current.getBoundingClientRect();
      const newHeight = workspaceRect.bottom - e.clientY;
      if (newHeight >= 60 && newHeight <= workspaceRect.height * 0.8) {
        setConsoleHeight(newHeight);
      }
    },
    [isDragging]
  );

  useEffect(() => {
    if (isDragging) {
      window.addEventListener("mousemove", onDragging);
      window.addEventListener("mouseup", stopDragging);
    } else {
      window.removeEventListener("mousemove", onDragging);
      window.removeEventListener("mouseup", stopDragging);
    }
    return () => {
      window.removeEventListener("mousemove", onDragging);
      window.removeEventListener("mouseup", stopDragging);
    };
  }, [isDragging, onDragging, stopDragging]);

  // Forfeit Trigger
  const handleConfirmForfeit = () => {
    if (socket && activeRoomId) {
      socket.emit("forfeit_match", {
        roomId: activeRoomId,
        userId: currentUserId,
      });
    }
    setShowExitModal(false);
  };

  // Safe Hydration Screen
  if (!roomData || !activeRoomId || !roomData.problem) {
    return (
      <div className="h-screen w-screen bg-[#141414] text-white flex flex-col items-center justify-center space-y-4 p-6 text-center">
        <Loader2 size={40} className="animate-spin text-[#A3FF12]" />
        <p className="text-xs font-bold tracking-widest text-gray-400 uppercase font-mono">
          Synchronizing Match Environment & Code Arena...
        </p>
        <button
          onClick={() => navigate("/battle")}
          className="px-4 py-2 bg-white/10 text-xs font-bold rounded-lg text-gray-300 hover:bg-white/20 transition"
        >
          Cancel & Return to Lobby
        </button>
      </div>
    );
  }

  return (
    <div className={`h-screen w-screen flex flex-col bg-[#181818] text-white overflow-hidden relative ${isDragging ? "select-none" : ""}`}>
      {/* Top Scoreboard & Countdown Header */}
      <BattleHeader
        opponentName={coreRival?.username || "Opponent"}
        opponentRating={coreRival?.rating || 1200}
        myRating={coreMe?.rating || 1200}
        totalCases={roomData.problem?.testCasesCount || roomData.problem?.testCases?.length || 1}
        passedCases={myPassedScore}
        opponentPassed={rivalPassedScore}
        overrideTimeLeft={matchTime}
        onLeaveClick={() => setShowExitModal(true)}
      />

      {/* Workspace Subheader */}
      <EditorHeader
        problemSlug={roomData.problem?.slug || "two-sum"}
        isBattleMode={true}
        roomId={activeRoomId}
      />

      {/* Main Split-Screen Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 w-full min-h-0 overflow-hidden border-t border-white/5">
        {/* Left: Problem Statement */}
        <div className="overflow-y-auto border-r border-white/5 h-full min-w-0 bg-[#141414]">
          <ProblemPanel problemData={roomData.problem} />
        </div>

        {/* Right: Code Editor & Console Output */}
        <div ref={workspaceRef} className="flex flex-col h-full overflow-hidden relative min-w-0 bg-[#1e1e1e]">
          <div className="flex-1 min-h-0 w-full overflow-hidden">
            <CodeEditor isBattleMode={true} problemData={roomData.problem} />
          </div>

          {/* Drag Handle */}
          <div
            onMouseDown={startDragging}
            className={`h-2 w-full cursor-row-resize transition-colors duration-150 relative z-30 flex items-center ${
              isDragging ? "bg-[#A3FF12]" : "bg-white/5 hover:bg-[#A3FF12]/40"
            }`}
          >
            <div className="absolute inset-x-0 mx-auto h-[2px] w-12 bg-white/20 rounded pointer-events-none" />
          </div>

          {/* Console */}
          <div
            style={{ height: `${consoleHeight}px` }}
            className="min-h-0 w-full overflow-hidden flex flex-col bg-[#141414] border-t border-white/5"
          >
            <ConsolePanel isBattleMode={true} problemData={roomData.problem} />
          </div>
        </div>
      </div>

      {/* Surrender Confirmation Modal */}
      {showExitModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in duration-150"
          onClick={() => setShowExitModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="forfeit-dialog-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-white/10 bg-[#141414] p-8 text-center shadow-2xl space-y-6"
          >
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-500/10 text-red-400 border border-red-500/20">
              <AlertTriangle size={32} />
            </div>

            <div className="space-y-2">
              <h3 id="forfeit-dialog-title" className="text-2xl font-black uppercase tracking-tight text-white">
                Forfeit Battle Engagement?
              </h3>
              <p className="text-xs text-gray-400 leading-relaxed max-w-xs mx-auto">
                Leaving the active battle arena now will forfeit the match, awarding an automatic victory to your opponent and deducting ELO rating points.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                ref={cancelForfeitRef}
                onClick={() => setShowExitModal(false)}
                className="rounded-xl border border-white/10 bg-[#1E1E1E] py-3.5 text-xs font-bold text-white transition hover:bg-white/10 uppercase tracking-wider focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3FF12]/50"
              >
                Return To Duel
              </button>
              <button
                onClick={handleConfirmForfeit}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-500 py-3.5 text-xs font-bold text-white transition hover:bg-red-600 uppercase tracking-wider shadow-[0_0_20px_rgba(239,68,68,0.3)]"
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

export default BattleRoom;