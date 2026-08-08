import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { DiffEditor } from "@monaco-editor/react";
import { Check, X, ShieldAlert } from "lucide-react";
import { getPlagiarismFlags, reviewPlagiarismFlag } from "../../api/admin";
import { getSubmissionById } from "../../api/submission";

const STATUS_TABS = ["pending", "confirmed", "dismissed"];

const STATUS_COLOR = {
  pending: "text-yellow-400 bg-yellow-500/10 border-yellow-500/20",
  confirmed: "text-red-400 bg-red-500/10 border-red-500/20",
  dismissed: "text-gray-400 bg-white/5 border-white/10",
};

function similarityColor(similarity) {
  if (similarity >= 0.9) return "text-red-400";
  if (similarity >= 0.75) return "text-orange-400";
  return "text-yellow-400";
}

function FlagRow({ flag, active, onSelect }) {
  return (
    <button
      onClick={() => onSelect(flag)}
      className={`flex w-full flex-col gap-1.5 rounded-xl border px-4 py-3 text-left transition ${
        active ? "border-[#A3FF12]/50 bg-[#A3FF12]/5" : "border-white/5 bg-[#1E1E1E] hover:border-white/10"
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-white">{flag.problem?.title || "Unknown problem"}</span>
        <span className={`text-xs font-bold ${similarityColor(flag.similarity)}`}>{Math.round(flag.similarity * 100)}%</span>
      </div>
      <p className="text-xs text-gray-500">
        {flag.userA?.username || "?"} vs {flag.userB?.username || "?"} &middot; {flag.context}
      </p>
      <span className={`w-fit rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${STATUS_COLOR[flag.status]}`}>
        {flag.status}
      </span>
    </button>
  );
}

function AdminPlagiarism() {
  const [statusFilter, setStatusFilter] = useState("pending");
  const [flags, setFlags] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [diffSources, setDiffSources] = useState(null);
  const [diffLoading, setDiffLoading] = useState(false);
  const [reviewing, setReviewing] = useState(false);

  const load = () => {
    setLoading(true);
    getPlagiarismFlags(statusFilter)
      .then((res) => setFlags(res.data || []))
      .catch(() => toast.error("Couldn't load plagiarism flags."))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    setSelected(null);
    setDiffSources(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    setDiffLoading(true);
    setDiffSources(null);
    Promise.all([getSubmissionById(selected.submissionA), getSubmissionById(selected.submissionB)])
      .then(([a, b]) => {
        if (cancelled) return;
        setDiffSources({
          original: a.data.sourceCode,
          modified: b.data.sourceCode,
          language: b.data.language === "cpp" ? "cpp" : b.data.language,
        });
      })
      .catch(() => {
        if (!cancelled) toast.error("Couldn't load submission code.");
      })
      .finally(() => {
        if (!cancelled) setDiffLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selected]);

  const handleReview = async (status) => {
    if (!selected) return;
    setReviewing(true);
    try {
      await reviewPlagiarismFlag(selected._id, status);
      toast.success(`Flag marked ${status}.`);
      setFlags((prev) => prev.filter((f) => f._id !== selected._id));
      setSelected(null);
      setDiffSources(null);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update flag.");
    } finally {
      setReviewing(false);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-3xl font-bold">
          <ShieldAlert className="text-[#A3FF12]" /> Plagiarism Review
        </h1>
      </div>

      <div className="mt-6 flex gap-2">
        {STATUS_TABS.map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wide transition ${
              statusFilter === s ? "bg-[#A3FF12] text-black" : "bg-white/5 text-gray-400 hover:bg-white/10"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="mt-6 flex flex-col gap-4 lg:flex-row">
        <div className="flex w-full flex-col gap-2 lg:w-80 lg:shrink-0">
          {loading ? (
            <p className="py-8 text-center text-xs text-gray-500">Loading...</p>
          ) : flags.length === 0 ? (
            <p className="py-8 text-center text-xs text-gray-500">No {statusFilter} flags.</p>
          ) : (
            flags.map((f) => <FlagRow key={f._id} flag={f} active={selected?._id === f._id} onSelect={setSelected} />)
          )}
        </div>

        <div className="min-h-[28rem] flex-1 overflow-hidden rounded-2xl border border-white/10 bg-[#141414]">
          {!selected ? (
            <div className="flex h-full min-h-[28rem] items-center justify-center text-sm text-gray-500">
              Select a flagged pair to inspect the diff.
            </div>
          ) : (
            <div className="flex h-full flex-col">
              <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
                <p className="text-xs text-gray-400">
                  <span className="font-semibold text-white">{selected.userA?.username}</span> vs{" "}
                  <span className="font-semibold text-white">{selected.userB?.username}</span> &middot;{" "}
                  <span className={similarityColor(selected.similarity)}>{Math.round(selected.similarity * 100)}% similar</span>
                </p>
                {selected.status === "pending" && (
                  <div className="flex gap-2">
                    <button
                      disabled={reviewing}
                      onClick={() => handleReview("dismissed")}
                      className="flex items-center gap-1 rounded-lg bg-white/5 px-3 py-1.5 text-xs font-bold text-gray-300 hover:bg-white/10 disabled:opacity-50"
                    >
                      <X size={13} /> Dismiss
                    </button>
                    <button
                      disabled={reviewing}
                      onClick={() => handleReview("confirmed")}
                      className="flex items-center gap-1 rounded-lg bg-red-500/10 px-3 py-1.5 text-xs font-bold text-red-400 hover:bg-red-500/20 disabled:opacity-50"
                    >
                      <Check size={13} /> Confirm
                    </button>
                  </div>
                )}
              </div>
              <div className="min-h-0 flex-1">
                {diffLoading || !diffSources ? (
                  <div className="flex h-full items-center justify-center text-sm text-gray-500">Loading diff...</div>
                ) : (
                  <DiffEditor
                    height="100%"
                    language={diffSources.language}
                    original={diffSources.original}
                    modified={diffSources.modified}
                    theme="vs-dark"
                    options={{ readOnly: true, fontSize: 13, minimap: { enabled: false }, renderSideBySide: true }}
                  />
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default AdminPlagiarism;
