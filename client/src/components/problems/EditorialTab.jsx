import { useEffect, useState } from "react";
import { Lock, BookOpen } from "lucide-react";
import { getEditorial } from "../../api/problem";
import { useAuth } from "../../context/AuthContext";

function EditorialTab({ problemSlug }) {
  const { isAuthenticated } = useAuth();
  const [state, setState] = useState({ loading: true, locked: false, solutions: [] });

  useEffect(() => {
    if (!problemSlug || !isAuthenticated) {
      setState({ loading: false, locked: true, solutions: [] });
      return;
    }
    let cancelled = false;
    getEditorial(problemSlug)
      .then((res) => {
        if (!cancelled) setState({ loading: false, locked: false, solutions: res.data?.referenceSolutions || [] });
      })
      .catch(() => {
        if (!cancelled) setState({ loading: false, locked: true, solutions: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [problemSlug, isAuthenticated]);

  if (state.loading) {
    return <p className="text-sm text-gray-500">Checking your progress...</p>;
  }

  if (state.locked) {
    return (
      <div className="flex flex-col items-center gap-3 py-12 text-center">
        <Lock size={22} className="text-gray-700" />
        <p className="text-sm font-semibold text-gray-300">Editorial locked</p>
        <p className="max-w-xs text-xs text-gray-500">
          Get an Accepted verdict on this problem to unlock the official solution.
        </p>
      </div>
    );
  }

  if (state.solutions.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-12 text-center">
        <BookOpen size={20} className="text-gray-700" />
        <p className="text-xs text-gray-600">No editorial has been written for this problem yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {state.solutions.map((sol) => (
        <div key={sol.language} className="rounded-xl border border-white/5 bg-[#1E1E1E] overflow-hidden">
          <div className="border-b border-white/5 bg-[#141414] px-4 py-2 text-xs font-bold uppercase tracking-wide text-[#A3FF12]">
            {sol.language}
          </div>
          <pre className="overflow-x-auto p-4 text-xs font-mono text-gray-300 whitespace-pre">{sol.code}</pre>
        </div>
      ))}
    </div>
  );
}

export default EditorialTab;
