import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Plus, Trash2, Save, Eye, EyeOff } from "lucide-react";
import {
  getProblemTestCases,
  createTestCase,
  updateTestCase,
  deleteTestCase,
} from "../../api/testcase";

const emptyTestCase = { input: "", expectedOutput: "", isHidden: false, order: 0 };

function AdminTestCaseManager({ problemSlug }) {
  const [testCases, setTestCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState(emptyTestCase);
  const [savingId, setSavingId] = useState(null);

  const load = () => {
    getProblemTestCases(problemSlug)
      .then((res) => setTestCases(res.data || []))
      .catch(() => toast.error("Couldn't load test cases."))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (problemSlug) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problemSlug]);

  const handleAdd = async () => {
    if (!draft.input.trim() && !draft.expectedOutput.trim()) {
      toast.error("Input and expected output can't both be empty.");
      return;
    }
    try {
      await createTestCase({ ...draft, problem: problemSlug, order: testCases.length });
      setDraft(emptyTestCase);
      load();
      toast.success("Test case added.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to add test case.");
    }
  };

  const handleFieldChange = (id, field, value) => {
    setTestCases((prev) => prev.map((tc) => (tc._id === id ? { ...tc, [field]: value } : tc)));
  };

  const handleSaveRow = async (tc) => {
    setSavingId(tc._id);
    try {
      await updateTestCase(tc._id, {
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        isHidden: tc.isHidden,
        order: tc.order,
      });
      toast.success("Test case updated.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update test case.");
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this test case? This can't be undone.")) return;
    try {
      await deleteTestCase(id);
      setTestCases((prev) => prev.filter((tc) => tc._id !== id));
      toast.success("Test case deleted.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete test case.");
    }
  };

  if (loading) return <p className="text-sm text-gray-500">Loading test cases...</p>;

  return (
    <div className="space-y-4">
      {testCases.length === 0 && (
        <p className="text-sm text-gray-500">No test cases yet — add the first one below.</p>
      )}

      {testCases.map((tc) => (
        <div key={tc._id} className="rounded-xl border border-white/10 bg-[#1E1E1E] p-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-gray-400">Input</label>
              <textarea
                value={tc.input}
                onChange={(e) => handleFieldChange(tc._id, "input", e.target.value)}
                rows={3}
                className="mt-1 w-full rounded-lg border border-white/10 bg-[#141414] p-2 font-mono text-xs text-white outline-none focus:border-[#A3FF12]"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-400">Expected Output</label>
              <textarea
                value={tc.expectedOutput}
                onChange={(e) => handleFieldChange(tc._id, "expectedOutput", e.target.value)}
                rows={3}
                className="mt-1 w-full rounded-lg border border-white/10 bg-[#141414] p-2 font-mono text-xs text-white outline-none focus:border-[#A3FF12]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => handleFieldChange(tc._id, "isHidden", !tc.isHidden)}
              className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                tc.isHidden ? "bg-yellow-500/10 text-yellow-400" : "bg-white/5 text-gray-400"
              }`}
            >
              {tc.isHidden ? <EyeOff size={14} /> : <Eye size={14} />}
              {tc.isHidden ? "Hidden from users" : "Visible sample"}
            </button>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleSaveRow(tc)}
                disabled={savingId === tc._id}
                className="flex items-center gap-1.5 rounded-lg bg-[#A3FF12] px-3 py-1.5 text-xs font-bold text-black transition hover:brightness-110 disabled:opacity-50"
              >
                <Save size={14} /> {savingId === tc._id ? "Saving..." : "Save"}
              </button>
              <button
                type="button"
                onClick={() => handleDelete(tc._id)}
                className="flex items-center gap-1.5 rounded-lg bg-red-500/10 px-3 py-1.5 text-xs font-bold text-red-400 transition hover:bg-red-500/20"
              >
                <Trash2 size={14} /> Delete
              </button>
            </div>
          </div>
        </div>
      ))}

      <div className="rounded-xl border border-dashed border-white/20 bg-[#1E1E1E]/40 p-4 space-y-3">
        <p className="text-xs font-bold uppercase tracking-wide text-gray-400">Add Test Case</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <textarea
            placeholder="Input"
            value={draft.input}
            onChange={(e) => setDraft((d) => ({ ...d, input: e.target.value }))}
            rows={3}
            className="w-full rounded-lg border border-white/10 bg-[#141414] p-2 font-mono text-xs text-white outline-none focus:border-[#A3FF12]"
          />
          <textarea
            placeholder="Expected Output"
            value={draft.expectedOutput}
            onChange={(e) => setDraft((d) => ({ ...d, expectedOutput: e.target.value }))}
            rows={3}
            className="w-full rounded-lg border border-white/10 bg-[#141414] p-2 font-mono text-xs text-white outline-none focus:border-[#A3FF12]"
          />
        </div>
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 text-xs font-semibold text-gray-400">
            <input
              type="checkbox"
              checked={draft.isHidden}
              onChange={(e) => setDraft((d) => ({ ...d, isHidden: e.target.checked }))}
            />
            Hidden test case
          </label>
          <button
            type="button"
            onClick={handleAdd}
            className="flex items-center gap-1.5 rounded-lg bg-[#A3FF12] px-4 py-2 text-xs font-bold text-black transition hover:brightness-110"
          >
            <Plus size={14} /> Add Test Case
          </button>
        </div>
      </div>
    </div>
  );
}

export default AdminTestCaseManager;
