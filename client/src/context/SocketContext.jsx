import { createContext, useContext, useEffect, useState } from "react";
import { io } from "socket.io-client";

const SocketContext = createContext(null);

// Same environment detection as api/axios.js, but pointed at the server's
// origin rather than the /api prefix — Socket.IO connects at the root.
const isProduction = typeof window !== "undefined" && !window.location.hostname.includes("localhost");
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL ||
  (isProduction ? "https://algoduel-server.onrender.com" : "http://localhost:5000");

export const SocketProvider = ({ children }) => {
    const [currentBattleRoom, setCurrentBattleRoom] = useState(null);
    const [isSearching, setIsSearching] = useState(false);
    const [isConnected, setIsConnected] = useState(false);

    // Lazy-initialized once and never replaced — every battle-related
    // component reads/writes through this same shared socket instance.
    const [socket] = useState(() => io(SOCKET_URL, {
        autoConnect: true,
        withCredentials: true,
        reconnection: true,
        reconnectionAttempts: 5,
        reconnectionDelay: 1000,
    }));

    useEffect(() => {
        const handleConnect = () => setIsConnected(true);
        const handleMatchFound = (roomData) => {
            setIsSearching(false);
            setCurrentBattleRoom(roomData);
        };
        const handleDisconnect = (reason) => {
            setIsConnected(false);
            if (reason === "io server disconnect") {
                setIsSearching(false);
            }
        };

        socket.on("connect", handleConnect);
        socket.on("match_found", handleMatchFound);
        socket.on("disconnect", handleDisconnect);

        return () => {
            socket.off("connect", handleConnect);
            socket.off("match_found", handleMatchFound);
            socket.off("disconnect", handleDisconnect);
        };
    }, [socket]);

    const startMatchmaking = (userProfile) => {
        if (!socket.connected) socket.connect();
        setIsSearching(true);
        setCurrentBattleRoom(null);
        socket.emit("join_queue", userProfile);
    };

    const cancelMatchmaking = (userId) => {
        setIsSearching(false);
        socket.emit("leave_queue", { userId });
    };

    const leaveRoom = () => {
        setCurrentBattleRoom(null);
        sessionStorage.removeItem("activeMatchRoom");
    };

    return (
        <SocketContext.Provider value={{
            socket,
            isSearching,
            currentBattleRoom,
            isConnected,
            startMatchmaking,
            cancelMatchmaking,
            leaveRoom,
        }}>
            {children}
        </SocketContext.Provider>
    );
};

export const useBattleSocket = () => useContext(SocketContext);
