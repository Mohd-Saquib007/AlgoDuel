import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Search, ShieldCheck, Ban, ShieldOff, Trash2, Users as UsersIcon } from "lucide-react";
import { getAdminUsers, setUserRole, setUserBanned, deleteAdminUser } from "../../api/admin";
import { useAuth } from "../../context/AuthContext";

function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState(null);
  const { user: me } = useAuth();
  const myId = String(me?._id || me?.id || "");

  const load = (searchTerm = search) => {
    setLoading(true);
    getAdminUsers({ search: searchTerm, limit: 50 })
      .then((res) => setUsers(res.data || []))
      .catch(() => toast.error("Couldn't load users."))
      .finally(() => setLoading(false));
  };

  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSearch = (e) => {
    e.preventDefault();
    load(search);
  };

  const handleToggleRole = async (targetUser) => {
    const nextRole = targetUser.role === "admin" ? "user" : "admin";
    if (!window.confirm(`${nextRole === "admin" ? "Promote" : "Demote"} ${targetUser.username} to ${nextRole}?`)) return;
    setBusyId(targetUser._id);
    try {
      const res = await setUserRole(targetUser._id, nextRole);
      setUsers((prev) => prev.map((u) => (u._id === targetUser._id ? { ...u, ...res.data } : u)));
      toast.success(`${targetUser.username} is now ${nextRole}.`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update role.");
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleBan = async (targetUser) => {
    const nextBanned = !targetUser.banned;
    if (!window.confirm(`${nextBanned ? "Ban" : "Unban"} ${targetUser.username}?`)) return;
    setBusyId(targetUser._id);
    try {
      const res = await setUserBanned(targetUser._id, nextBanned);
      setUsers((prev) => prev.map((u) => (u._id === targetUser._id ? { ...u, ...res.data } : u)));
      toast.success(`${targetUser.username} ${nextBanned ? "banned" : "unbanned"}.`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update ban status.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteUser = async (targetUser) => {
    if (!window.confirm(`Permanently delete ${targetUser.username}? This can't be undone.`)) return;
    setBusyId(targetUser._id);
    try {
      await deleteAdminUser(targetUser._id);
      setUsers((prev) => prev.filter((u) => u._id !== targetUser._id));
      toast.success(`${targetUser.username} deleted.`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete user.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-3xl font-bold">
          <UsersIcon className="text-[#A3FF12]" /> Users
        </h1>
      </div>

      <form onSubmit={handleSearch} className="mt-6 flex max-w-md gap-2">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by username or email..."
            className="w-full rounded-xl border border-white/10 bg-[#1E1E1E] py-2.5 pl-9 pr-3 text-sm text-white placeholder-gray-500 focus:border-[#A3FF12]/50 focus:outline-none"
          />
        </div>
        <button type="submit" className="rounded-xl bg-white/5 px-4 py-2.5 text-sm font-bold text-gray-300 hover:bg-white/10">
          Search
        </button>
      </form>

      {loading ? (
        <p className="mt-8 text-gray-500">Loading...</p>
      ) : users.length === 0 ? (
        <p className="mt-8 text-gray-500">No users found.</p>
      ) : (
        <div className="mt-8 overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#252526] text-xs uppercase tracking-wide text-gray-400">
              <tr>
                <th className="px-5 py-3">Username</th>
                <th className="px-5 py-3">Email</th>
                <th className="px-5 py-3">Rating</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const isSelf = String(u._id) === myId;
                return (
                  <tr key={u._id} className="border-t border-white/5 bg-[#1E1E1E] hover:bg-[#242424]">
                    <td className="px-5 py-3 font-semibold">
                      {u.username}
                      {isSelf && <span className="ml-2 text-[10px] font-bold uppercase tracking-wide text-gray-500">(you)</span>}
                    </td>
                    <td className="px-5 py-3 text-gray-400">{u.email}</td>
                    <td className="px-5 py-3 text-gray-400">{u.rating ?? "—"}</td>
                    <td className="px-5 py-3">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                          u.role === "admin"
                            ? "text-[#A3FF12] bg-[#A3FF12]/10 border-[#A3FF12]/20"
                            : "text-gray-400 bg-white/5 border-white/10"
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                          u.banned ? "text-red-400 bg-red-500/10 border-red-500/20" : "text-green-400 bg-green-500/10 border-green-500/20"
                        }`}
                      >
                        {u.banned ? "Banned" : "Active"}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          disabled={isSelf || busyId === u._id}
                          onClick={() => handleToggleRole(u)}
                          className="flex items-center gap-1 rounded-lg bg-white/5 px-3 py-1.5 text-xs font-bold text-gray-300 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {u.role === "admin" ? <ShieldOff size={13} /> : <ShieldCheck size={13} />}
                          {u.role === "admin" ? "Demote" : "Promote"}
                        </button>
                        <button
                          disabled={isSelf || busyId === u._id}
                          onClick={() => handleToggleBan(u)}
                          className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40 ${
                            u.banned ? "bg-green-500/10 text-green-400 hover:bg-green-500/20" : "bg-red-500/10 text-red-400 hover:bg-red-500/20"
                          }`}
                        >
                          <Ban size={13} /> {u.banned ? "Unban" : "Ban"}
                        </button>
                        <button
                          disabled={isSelf || busyId === u._id}
                          onClick={() => handleDeleteUser(u)}
                          className="flex items-center gap-1 rounded-lg bg-red-500/10 px-3 py-1.5 text-xs font-bold text-red-400 hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Trash2 size={13} /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default AdminUsers;
