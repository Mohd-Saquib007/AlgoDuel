import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Flame, ArrowRight } from "lucide-react";
import { getDailyProblem } from "../../api/problem";

const DIFFICULTY_COLOR = {
  Easy: "bg-green-500/10 text-green-400",
  Medium: "bg-yellow-500/10 text-yellow-400",
  Hard: "bg-red-500/10 text-red-400",
};

function DailyChallengeCard() {
  const navigate = useNavigate();
  const [problem, setProblem] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getDailyProblem()
      .then((res) => {
        if (!cancelled) setProblem(res.data || null);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading || !problem) return null;

  return (
    <div className="mt-20 rounded-3xl border border-[#A3FF12]/20 bg-gradient-to-r from-[#252526] to-[#1E1E1E] p-8">

      <div className="flex items-center gap-3">

        <div className="rounded-xl bg-[#A3FF12]/10 p-3">

          <Flame
            size={26}
            className="text-[#A3FF12]"
          />

        </div>

        <div>

          <p className="text-[#A3FF12] font-medium">
            Daily Challenge
          </p>

          <h2 className="mt-1 text-3xl font-bold">
            {problem.title}
          </h2>

        </div>

      </div>

      <div className="mt-8 flex flex-wrap gap-3">

        <span className={`rounded-full px-4 py-2 text-sm ${DIFFICULTY_COLOR[problem.difficulty] || "bg-white/5 text-gray-400"}`}>
          {problem.difficulty}
        </span>

        {(problem.tags || []).slice(0, 2).map((tag) => (
          <span key={tag} className="rounded-full bg-cyan-500/10 px-4 py-2 text-sm text-cyan-400">
            {tag}
          </span>
        ))}

      </div>

      <p className="mt-8 max-w-3xl leading-8 text-gray-400">
        Solve today's featured challenge to sharpen your skills and keep
        your streak going.
      </p>

      <button
        onClick={() => navigate(`/workspace/${problem.slug}`)}
        className="
          mt-10
          flex
          items-center
          gap-2
          rounded-xl
          bg-[#A3FF12]
          px-6
          py-3
          font-semibold
          text-black
          transition-all
          hover:gap-3
        "
      >

        Solve Now

        <ArrowRight size={18} />

      </button>

    </div>
  );
}

export default DailyChallengeCard;
