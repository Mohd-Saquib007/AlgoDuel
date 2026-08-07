import { useEffect, useState } from "react";
import { DiffEditor } from "@monaco-editor/react";
import { History, X } from "lucide-react";
import { getMySubmissions, getSubmissionById } from "../../api/submission";

const VERDICT_COLOR = {
  Accepted: "text-green-400 bg-green-500/10 border-green-500/20",
  "Wrong Answer": "text-red-400 bg-red-500/10 border-red-500/20",
  "Compilation Error": "text-orange-400 bg-orange-500/10 border-orange-500/20",
  "Time Limit Exceeded": "text-yellow-400 bg-yellow-500/10 border-yellow-500/20",
};

function formatTimestamp(iso) {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function SubmissionRow({ submission, selected, disabled, onToggle }) {
  const verdictClass = VERDICT_COLOR[submission.verdict] || "text-gray-400 bg-white/5 border-white/10";
  return (
    <button
      onClick={() => onToggle(submission._id)}
      disabled={disabled && !selected}
      className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition ${
        selected
          ? "border-[#A3FF12]/50 bg-[#A3FF12]/5"
          : "border-white/5 bg-[#1E1E1E] hover:border-white/10"
      } ${disabled && !selected ? "opacity-40 cursor-not-allowed" : ""}`}
    >
      <div className="flex items-center gap-3">
        <span className="font-mono text-xs text-gray-500">{formatTimestamp(submission.createdAt)}</span>
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-400">{submission.language}</span>
      </div>
      <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${verdictClass}`}>
        {submission.verdict}
      </span>
    </button>
  );
}

function SubmissionDiffViewer({ problemId, onClose }) {
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState([]);
  const [diffSources, setDiffSources] = useState(null);
  const [diffLoading, setDiffLoading] = useState(false);

  useEffect(() => {
    if (!problemId) return;
    let cancelled = false;
    setLoading(true);
    getMySubmissions({ problemId, limit: 50 })
      .then((res) => {
        if (!cancelled) setSubmissions(res.data || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [problemId]);

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  useEffect(() => {
    if (selectedIds.length !== 2) {
      setDiffSources(null);
      return;
    }
    let cancelled = false;
    setDiffLoading(true);
    Promise.all(selectedIds.map((id) => getSubmissionById(id)))
      .then(([a, b]) => {
        if (cancelled) return;
        setDiffSources({
          original: { code: a.data.sourceCode, label: formatTimestamp(a.data.createdAt) },
          modified: { code: b.data.sourceCode, label: formatTimestamp(b.data.createdAt) },
          language: b.data.language,
        });
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setDiffLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedIds]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="diff-viewer-title"
        className="flex h-full max-h-[85vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#141414] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <h2 id="diff-viewer-title" className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-white">
            <History size={16} className="text-[#A3FF12]" /> Compare Submissions
          </h2>
          <button
            onClick={onClose}
            aria-label="Close compare view"
            className="rounded-lg p-1.5 text-gray-400 transition hover:bg-white/10 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-1 min-h-0 flex-col gap-4 overflow-hidden p-6 lg:flex-row">
          {/* Submission picker */}
          <div className="flex w-full flex-col gap-2 overflow-y-auto lg:w-72 lg:shrink-0">
            <p className="text-xs text-gray-500">
              Pick two attempts to compare {selectedIds.length}/2 selected
            </p>
            {loading ? (
              <div className="py-8 text-center text-xs text-gray-500">Loading history...</div>
            ) : submissions.length === 0 ? (
              <div className="py-8 text-center text-xs text-gray-500">No submissions for this problem yet.</div>
            ) : (
              submissions.map((s) => (
                <SubmissionRow
                  key={s._id}
                  submission={s}
                  selected={selectedIds.includes(s._id)}
                  disabled={selectedIds.length >= 2}
                  onToggle={toggleSelect}
                />
              ))
            )}
          </div>

          {/* Diff pane */}
          <div className="min-h-0 flex-1 overflow-hidden rounded-xl border border-white/5">
            {selectedIds.length < 2 ? (
              <div className="flex h-full items-center justify-center text-sm text-gray-500">
                Select two submissions to see what changed.
              </div>
            ) : diffLoading || !diffSources ? (
              <div className="flex h-full items-center justify-center text-sm text-gray-500">Loading diff...</div>
            ) : (
              <DiffEditor
                height="100%"
                language={diffSources.language === "cpp" ? "cpp" : diffSources.language}
                original={diffSources.original.code}
                modified={diffSources.modified.code}
                theme="vs-dark"
                options={{ readOnly: true, fontSize: 13, minimap: { enabled: false }, renderSideBySide: true }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default SubmissionDiffViewer;
