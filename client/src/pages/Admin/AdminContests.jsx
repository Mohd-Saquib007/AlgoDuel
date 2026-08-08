import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { getContests, deleteContest } from "../../api/contest";

const STATUS_COLOR = { upcoming: "text-cyan-400", live: "text-[#A3FF12]", ended: "text-gray-500" };

function AdminContests() {
  const [contests, setContests] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    getContests()
      .then((res) => setContests(res.data || []))
      .catch(() => toast.error("Couldn't load contests."))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const handleDelete = async (id, title) => {
    if (!window.confirm(`Delete "${title}"? This can't be undone.`)) return;
    try {
      await deleteContest(id);
      setContests((prev) => prev.filter((c) => c._id !== id));
      toast.success("Contest deleted.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete contest.");
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Contests</h1>
        <Link
          to="/admin/contests/new"
          className="flex items-center gap-2 rounded-xl bg-[#A3FF12] px-5 py-2.5 text-sm font-bold text-black transition hover:brightness-110"
        >
          <Plus size={16} /> New Contest
        </Link>
      </div>

      {loading ? (
        <p className="mt-8 text-gray-500">Loading...</p>
      ) : contests.length === 0 ? (
        <p className="mt-8 text-gray-500">No contests yet — create the first one.</p>
      ) : (
        <div className="mt-8 overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#252526] text-xs uppercase tracking-wide text-gray-400">
              <tr>
                <th className="px-5 py-3">Title</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Starts</th>
                <th className="px-5 py-3">Problems</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {contests.map((c) => (
                <tr key={c._id} className="border-t border-white/5 bg-[#1E1E1E] hover:bg-[#242424]">
                  <td className="px-5 py-3 font-semibold">{c.title}</td>
                  <td className={`px-5 py-3 font-semibold capitalize ${STATUS_COLOR[c.status] || ""}`}>{c.status}</td>
                  <td className="px-5 py-3 text-gray-400">{new Date(c.startTime).toLocaleString()}</td>
                  <td className="px-5 py-3 text-gray-400">{c.problemCount ?? 0}</td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-2">
                      <Link
                        to={`/admin/contests/${c._id}/edit`}
                        className="flex items-center gap-1 rounded-lg bg-white/5 px-3 py-1.5 text-xs font-bold text-gray-300 hover:bg-white/10"
                      >
                        <Pencil size={13} /> Edit
                      </Link>
                      <button
                        onClick={() => handleDelete(c._id, c.title)}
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

export default AdminContests;
