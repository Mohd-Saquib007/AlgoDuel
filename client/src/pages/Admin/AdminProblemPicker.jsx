import { useEffect, useState } from "react";
import { ArrowUp, ArrowDown, X } from "lucide-react";
import { getProblems } from "../../api/problem";

// Reusable searchable multi-select for picking problems by _id. Pass
// `orderable` for Contest's ordered problem list (up/down reordering);
// omit it for Tournament's unordered problem pool.
function AdminProblemPicker({ selectedIds, onChange, orderable = false }) {
  const [allProblems, setAllProblems] = useState([]);
  const [search, setSearch] = useState("");

  useEffect(() => {
    getProblems().then((res) => setAllProblems(res.data || [])).catch(() => {});
  }, []);

  const selectedProblems = selectedIds
    .map((id) => allProblems.find((p) => p._id === id))
    .filter(Boolean);

  const availableProblems = allProblems.filter(
    (p) => !selectedIds.includes(p._id) && p.title.toLowerCase().includes(search.toLowerCase())
  );

  const addProblem = (id) => onChange([...selectedIds, id]);
  const removeProblem = (id) => onChange(selectedIds.filter((x) => x !== id));
  const move = (idx, dir) => {
    const next = [...selectedIds];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    onChange(next);
  };

  return (
    <div className="space-y-3">
      {selectedProblems.length > 0 && (
        <div className="space-y-2">
          {selectedProblems.map((p, i) => (
            <div key={p._id} className="flex items-center justify-between rounded-lg bg-[#1E1E1E] px-3 py-2 text-sm">
              <span>
                {orderable && <span className="mr-2 font-mono text-gray-500">{String.fromCharCode(65 + i)}.</span>}
                {p.title} <span className="text-xs text-gray-500">({p.difficulty})</span>
              </span>
              <div className="flex items-center gap-1">
                {orderable && (
                  <>
                    <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="p-1 text-gray-400 hover:text-white disabled:opacity-30">
                      <ArrowUp size={14} />
                    </button>
                    <button type="button" onClick={() => move(i, 1)} disabled={i === selectedProblems.length - 1} className="p-1 text-gray-400 hover:text-white disabled:opacity-30">
                      <ArrowDown size={14} />
                    </button>
                  </>
                )}
                <button type="button" onClick={() => removeProblem(p._id)} className="p-1 text-red-400 hover:text-red-300">
                  <X size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search problems to add..."
        className="w-full rounded-lg border border-white/10 bg-[#1E1E1E] p-2.5 text-sm text-white outline-none focus:border-[#A3FF12]"
      />
      {search && (
        <div className="max-h-48 overflow-y-auto rounded-lg border border-white/10">
          {availableProblems.length === 0 ? (
            <p className="p-3 text-xs text-gray-500">No matching problems.</p>
          ) : (
            availableProblems.map((p) => (
              <button
                type="button"
                key={p._id}
                onClick={() => { addProblem(p._id); setSearch(""); }}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-sm text-gray-300 hover:bg-white/5"
              >
                {p.title} <span className="text-xs text-gray-500">{p.difficulty}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export default AdminProblemPicker;
