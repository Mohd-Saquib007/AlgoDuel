import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { getTournaments, deleteTournament } from "../../api/tournament";

const STATUS_COLOR = { upcoming: "text-cyan-400", live: "text-[#A3FF12]", ended: "text-gray-500" };

function AdminTournaments() {
  const [tournaments, setTournaments] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    getTournaments()
      .then((res) => setTournaments(res.data || []))
      .catch(() => toast.error("Couldn't load tournaments."))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const handleDelete = async (id, title) => {
    if (!window.confirm(`Delete "${title}"? This can't be undone.`)) return;
    try {
      await deleteTournament(id);
      setTournaments((prev) => prev.filter((t) => t._id !== id));
      toast.success("Tournament deleted.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete tournament.");
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Tournaments</h1>
        <Link
          to="/admin/tournaments/new"
          className="flex items-center gap-2 rounded-xl bg-[#A3FF12] px-5 py-2.5 text-sm font-bold text-black transition hover:brightness-110"
        >
          <Plus size={16} /> New Tournament
        </Link>
      </div>

      {loading ? (
        <p className="mt-8 text-gray-500">Loading...</p>
      ) : tournaments.length === 0 ? (
        <p className="mt-8 text-gray-500">No tournaments yet — create the first one.</p>
      ) : (
        <div className="mt-8 overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#252526] text-xs uppercase tracking-wide text-gray-400">
              <tr>
                <th className="px-5 py-3">Title</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Starts</th>
                <th className="px-5 py-3">Match Length</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {tournaments.map((t) => (
                <tr key={t._id} className="border-t border-white/5 bg-[#1E1E1E] hover:bg-[#242424]">
                  <td className="px-5 py-3 font-semibold">{t.title}</td>
                  <td className={`px-5 py-3 font-semibold capitalize ${STATUS_COLOR[t.status] || ""}`}>{t.status}</td>
                  <td className="px-5 py-3 text-gray-400">{new Date(t.startTime).toLocaleString()}</td>
                  <td className="px-5 py-3 text-gray-400">{Math.round((t.settings?.matchDurationSeconds || 300) / 60)} min</td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-2">
                      <Link
                        to={`/admin/tournaments/${t._id}/edit`}
                        className="flex items-center gap-1 rounded-lg bg-white/5 px-3 py-1.5 text-xs font-bold text-gray-300 hover:bg-white/10"
                      >
                        <Pencil size={13} /> Edit
                      </Link>
                      <button
                        onClick={() => handleDelete(t._id, t.title)}
                        className="flex items-center gap-1 rounded-lg bg-red-500/10 px-3 py-1.5 text-xs font-bold text-red-400 hover:bg-red-500/20"
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default AdminTournaments;
