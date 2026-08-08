import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, Check, Trophy, Swords, MessageSquare, Flag } from "lucide-react";
import { getNotifications, markNotificationRead, markAllNotificationsRead } from "../../api/notification";
import { useBattleSocket } from "../../context/SocketContext";

const TYPE_ICON = {
  battle_result: Swords,
  tournament_match_result: Swords,
  tournament_ended: Trophy,
  discussion_reply: MessageSquare,
};

function timeAgo(iso) {
  const seconds = Math.floor((Date.now() - new Date(iso)) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const { socket } = useBattleSocket();
  const navigate = useNavigate();
  const containerRef = useRef(null);

  const load = () => {
    getNotifications({ limit: 20 })
      .then((res) => {
        setNotifications(res.data || []);
        setUnreadCount(res.unreadCount || 0);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  // Live push — a new notification lands in the list immediately without
  // waiting for the next poll/open, and bumps the badge.
  useEffect(() => {
    if (!socket) return;
    const handleNotification = (doc) => {
      setNotifications((prev) => [doc, ...prev].slice(0, 20));
      setUnreadCount((prev) => prev + 1);
    };
    socket.on("notification", handleNotification);
    return () => socket.off("notification", handleNotification);
  }, [socket]);

  // Close on outside click.
  useEffect(() => {
    if (!open) return;
    const handleClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  const handleToggle = () => {
    setOpen((o) => !o);
    if (!open) load(); // refresh on open in case another tab/socket miss happened
  };

  const handleItemClick = async (item) => {
    if (!item.read) {
      setNotifications((prev) => prev.map((n) => (n._id === item._id ? { ...n, read: true } : n)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
      markNotificationRead(item._id).catch(() => {});
    }
    setOpen(false);
    if (item.link) navigate(item.link);
  };

  const handleMarkAllRead = async (e) => {
    e.stopPropagation();
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
    markAllNotificationsRead().catch(() => {});
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        onClick={handleToggle}
        aria-label="Notifications"
        aria-expanded={open}
        className="relative rounded-xl p-2.5 text-gray-400 transition hover:bg-white/5 hover:text-white border border-transparent hover:border-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3FF12]/50"
      >
        <Bell size={20} />
        {unreadCount > 0 && (
          <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white ring-2 ring-[#1E1E1E]">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-3 w-80 max-h-96 overflow-hidden rounded-2xl border border-white/10 bg-[#252526] shadow-xl flex flex-col">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <p className="text-sm font-bold text-white">Notifications</p>
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                className="flex items-center gap-1 text-[11px] font-semibold text-[#A3FF12] hover:underline"
              >
                <Check size={12} /> Mark all read
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto">
            {loading ? (
              <p className="p-6 text-center text-xs text-gray-500">Loading...</p>
            ) : notifications.length === 0 ? (
              <p className="p-6 text-center text-xs text-gray-500">You're all caught up.</p>
            ) : (
              notifications.map((n) => {
                const Icon = TYPE_ICON[n.type] || Flag;
                return (
                  <button
                    key={n._id}
                    onClick={() => handleItemClick(n)}
                    className={`flex w-full items-start gap-3 border-b border-white/5 px-4 py-3 text-left transition hover:bg-white/5 ${
                      !n.read ? "bg-[#A3FF12]/5" : ""
                    }`}
                  >
                    <div className={`mt-0.5 rounded-lg p-1.5 ${!n.read ? "bg-[#A3FF12]/10 text-[#A3FF12]" : "bg-white/5 text-gray-500"}`}>
                      <Icon size={14} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={`text-xs font-semibold ${!n.read ? "text-white" : "text-gray-400"}`}>{n.title}</p>
                      {n.message && <p className="mt-0.5 text-[11px] text-gray-500 line-clamp-2">{n.message}</p>}
                      <p className="mt-1 text-[10px] text-gray-600">{timeAgo(n.createdAt)}</p>
                    </div>
                    {!n.read && <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#A3FF12]" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default NotificationBell;
