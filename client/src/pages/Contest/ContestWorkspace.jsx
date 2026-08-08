import { useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams, Link } from "react-router-dom";
import { Clock, Trophy, ArrowLeft } from "lucide-react";
import { ExecutionProvider } from "../../context/ExecutionContext";
import EditorHeader from "../../components/workspace/EditorHeader";
import ProblemPanel from "../../components/workspace/ProblemPanel";
import CodeEditor from "../../components/workspace/CodeEditor";
import ConsolePanel from "../../components/workspace/ConsolePanel";
import { getContestBySlug } from "../../api/contest";

function useCountdown(endTime) {
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    if (!endTime) return;
    setRemaining(Math.max(0, new Date(endTime) - Date.now()));

    const interval = setInterval(() => {
      setRemaining(Math.max(0, new Date(endTime) - Date.now()));
    }, 1000);
    return () => clearInterval(interval);
  }, [endTime]);

  const hours = Math.floor(remaining / 3600000);
  const minutes = Math.floor((remaining % 3600000) / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);
  return { remaining, label: `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}` };
}

function ContestWorkspace() {
  const { slug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [contest, setContest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!slug) return;
    getContestBySlug(slug)
      .then((res) => setContest(res.data))
      .catch(() => setError("Couldn't load this contest."))
      .finally(() => setLoading(false));
  }, [slug]);

  const activeSlug = searchParams.get("problem") || contest?.problems?.[0]?.problem?.slug;
  const countdown = useCountdown(contest?.endTime);

  const activeIndex = useMemo(
    () => contest?.problems?.findIndex((p) => p.problem.slug === activeSlug) ?? -1,
    [contest, activeSlug]
  );

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#1E1E1E] text-white">
        <div className="animate-pulse text-gray-500">Loading contest workspace...</div>
      </div>
    );
  }

  if (error || !contest) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 bg-[#1E1E1E] text-white">
        <p className="text-red-400">{error || "Contest not found."}</p>
        <Link to="/contests" className="flex items-center gap-2 text-[#A3FF12] hover:underline">
          <ArrowLeft size={16} /> Back to Contests
        </Link>
      </div>
    );
  }

  if (contest.status === "upcoming") {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 bg-[#1E1E1E] text-white text-center px-6">
        <Trophy size={28} className="text-[#A3FF12]" />
        <p className="text-xl font-bold">This contest hasn't started yet.</p>
        <Link to={`/contests/${slug}`} className="text-[#A3FF12] hover:underline">Back to contest details</Link>
      </div>
    );
  }

  return (
    <div className="h-screen bg-[#1E1E1E] text-white flex flex-col overflow-hidden">
      {/* Contest Header */}
      <div className="flex items-center justify-between border-b border-white/10 bg-[#252526] px-6 py-4">
        <div>
          <div className="flex items-center gap-3">
            <Trophy size={22} className="text-[#A3FF12]" />
            <h1 className="text-xl font-bold">{contest.title}</h1>
          </div>
          <p className="mt-1 text-sm text-gray-400">
            Problem {activeIndex >= 0 ? String.fromCharCode(65 + activeIndex) : "?"} of {contest.problems.length}
          </p>
        </div>

        <div className={`flex items-center gap-3 rounded-xl px-5 py-3 ${countdown.remaining === 0 ? "bg-red-500/10 text-red-400" : "bg-[#1E1E1E]"}`}>
          <Clock className="text-[#A3FF12]" size={18} />
          <span className="font-mono text-xl font-bold tabular-nums">
            {countdown.remaining === 0 ? "TIME UP" : countdown.label}
          </span>
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid flex-1 min-h-0 grid-cols-1 lg:grid-cols-[220px_1fr_1fr]">
        {/* Sidebar */}
        <div className="hidden border-r border-white/10 bg-[#252526] p-5 lg:block overflow-y-auto">
          <h2 className="mb-6 text-sm font-bold uppercase tracking-widest text-gray-400">Problems</h2>
          <div className="space-y-2">
            {contest.problems.map((entry, index) => (
              <button
                key={entry.problem._id}
                onClick={() => setSearchParams({ problem: entry.problem.slug })}
                className={`w-full rounded-xl px-4 py-3 text-left text-sm font-semibold transition ${
                  entry.problem.slug === activeSlug ? "bg-[#A3FF12] text-black" : "bg-[#1E1E1E] hover:bg-[#303030] text-gray-300"
                }`}
              >
                {String.fromCharCode(65 + index)}. {entry.problem.title}
              </button>
            ))}
          </div>
        </div>

        <ExecutionProvider key={activeSlug}>
          <div className="overflow-y-auto border-r border-white/10 min-h-0">
            <ProblemPanel problemSlug={activeSlug} />
          </div>

          <div className="grid grid-rows-[auto_1fr_240px] min-h-0">
            <EditorHeader problemSlug={activeSlug} contestId={contest._id} backPath={`/contests/${slug}`} />
            <CodeEditor problemSlug={activeSlug} />
            <ConsolePanel problemSlug={activeSlug} />
          </div>
        </ExecutionProvider>
      </div>
    </div>
  );
}

export default ContestWorkspace;
