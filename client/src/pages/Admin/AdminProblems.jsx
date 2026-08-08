import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { getProblems, deleteProblem } from "../../api/problem";

const DIFFICULTY_COLOR = {
  Easy: "text-green-400",
  Medium: "text-yellow-400",
  Hard: "text-red-400",
};

function AdminProblems() {
  const [problems, setProblems] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    getProblems()
      .then((res) => setProblems(res.data || []))
      .catch(() => toast.error("Couldn't load problems."))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const handleDelete = async (id, title) => {
    if (!window.confirm(`Delete "${title}"? This can't be undone.`)) return;
    try {
      await deleteProblem(id);
      setProblems((prev) => prev.filter((p) => p._id !== id));
      toast.success("Problem deleted.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete problem.");
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Problems</h1>
        <Link
          to="/admin/problems/new"
          className="flex items-center gap-2 rounded-xl bg-[#A3FF12] px-5 py-2.5 text-sm font-bold text-black transition hover:brightness-110"
        >
          <Plus size={16} /> New Problem
        </Link>
      </div>

      {loading ? (
        <p className="mt-8 text-gray-500">Loading...</p>
      ) : problems.length === 0 ? (
        <p className="mt-8 text-gray-500">No problems yet — create the first one.</p>
      ) : (
        <div className="mt-8 overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#252526] text-xs uppercase tracking-wide text-gray-400">
              <tr>
                <th className="px-5 py-3">Title</th>
                <th className="px-5 py-3">Slug</th>
                <th className="px-5 py-3">Difficulty</th>
                <th className="px-5 py-3">Tags</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {problems.map((p) => (
                <tr key={p._id} className="border-t border-white/5 bg-[#1E1E1E] hover:bg-[#242424]">
                  <td className="px-5 py-3 font-semibold">{p.title}</td>
                  <td className="px-5 py-3 font-mono text-gray-400">{p.slug}</td>
                  <td className={`px-5 py-3 font-semibold ${DIFFICULTY_COLOR[p.difficulty] || ""}`}>{p.difficulty}</td>
                  <td className="px-5 py-3 text-gray-400">{(p.tags || []).join(", ") || "—"}</td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-2">
                      <Link
                        to={`/admin/problems/${p.slug}/edit`}
                        className="flex items-center gap-1 rounded-lg bg-white/5 px-3 py-1.5 text-xs font-bold text-gray-300 hover:bg-white/10"
                      >
                        <Pencil size={13} /> Edit
                      </Link>
                      <button
                        onClick={() => handleDelete(p._id, p.title)}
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

export default AdminProblems;
