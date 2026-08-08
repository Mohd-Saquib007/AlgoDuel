import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Users, Code2, Send, Trophy, Swords, BarChart3 } from "lucide-react";
import { getAdminAnalytics } from "../../api/admin";

const VERDICT_COLOR = {
  Accepted: "#4ade80",
  "Wrong Answer": "#f87171",
  "Compilation Error": "#fb923c",
  "Time Limit Exceeded": "#facc15",
};

function StatTile({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-[#141414] p-5">
      <div className="rounded-xl bg-[#A3FF12]/10 p-3 text-[#A3FF12]">
        <Icon size={20} />
      </div>
      <div>
        <p className="text-2xl font-black text-white">{value}</p>
        <p className="text-xs uppercase tracking-wide text-gray-500">{label}</p>
      </div>
    </div>
  );
}

// Lightweight dependency-free SVG bar chart — client has no charting library
// installed and a 30-point daily series doesn't need one.
function BarChart({ data, valueKey = "count", color = "#A3FF12" }) {
  const width = 720;
  const height = 160;
  const padding = 4;
  const max = Math.max(1, ...data.map((d) => d[valueKey]));
  const barWidth = (width - padding * 2) / data.length;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-40" preserveAspectRatio="none">
      {data.map((d, i) => {
        const barHeight = (d[valueKey] / max) * (height - 20);
        const x = padding + i * barWidth;
        const y = height - barHeight;
        return (
          <g key={d.date}>
            <rect
              x={x + 1}
              y={y}
              width={Math.max(1, barWidth - 2)}
              height={barHeight}
              fill={color}
              opacity={d[valueKey] === 0 ? 0.15 : 0.85}
              rx={1.5}
            >
              <title>{`${d.date}: ${d[valueKey]}`}</title>
            </rect>
          </g>
        );
      })}
    </svg>
  );
}

function VerdictBar({ breakdown }) {
  const total = breakdown.reduce((sum, v) => sum + v.count, 0) || 1;
  return (
    <div className="space-y-3">
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-white/5">
        {breakdown.map((v) => (
          <div
            key={v.verdict}
            style={{ width: `${(v.count / total) * 100}%`, backgroundColor: VERDICT_COLOR[v.verdict] || "#9ca3af" }}
            title={`${v.verdict}: ${v.count}`}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {breakdown.map((v) => (
          <div key={v.verdict} className="flex items-center gap-1.5 text-xs text-gray-400">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: VERDICT_COLOR[v.verdict] || "#9ca3af" }} />
            {v.verdict} <span className="text-gray-600">({v.count})</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function TopList({ items, countKey, countLabel }) {
  const max = Math.max(1, ...items.map((i) => i[countKey]));
  return (
    <div className="space-y-2.5">
      {items.map((item) => (
        <div key={item.slug} className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-gray-300">{item.title}</span>
            <span className="text-gray-500">
              {item[countKey]} {countLabel}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/5">
            <div
              className="h-full rounded-full bg-[#A3FF12]/70"
              style={{ width: `${(item[countKey] / max) * 100}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function AdminAnalytics() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getAdminAnalytics()
      .then((res) => setData(res.data))
      .catch(() => toast.error("Couldn't load analytics."))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p className="text-gray-500">Loading analytics...</p>;
  if (!data) return <p className="text-gray-500">No analytics data available.</p>;

  return (
    <div>
      <h1 className="flex items-center gap-2 text-3xl font-bold">
        <BarChart3 className="text-[#A3FF12]" /> Analytics
      </h1>

      <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
        <StatTile icon={Users} label="Users" value={data.totals.users} />
        <StatTile icon={Code2} label="Problems" value={data.totals.problems} />
        <StatTile icon={Send} label="Submissions" value={data.totals.submissions} />
        <StatTile icon={Trophy} label="Live Contests" value={data.totals.liveContests} />
        <StatTile icon={Swords} label="Live Tournaments" value={data.totals.liveTournaments} />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-[#141414] p-6">
          <h2 className="mb-4 text-xs font-bold uppercase tracking-widest text-gray-400">Submissions — Last 30 Days</h2>
          <BarChart data={data.submissionsByDay} />
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#141414] p-6">
          <h2 className="mb-4 text-xs font-bold uppercase tracking-widest text-gray-400">Signups — Last 30 Days</h2>
          <BarChart data={data.signupsByDay} color="#60a5fa" />
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-[#141414] p-6">
          <h2 className="mb-4 text-xs font-bold uppercase tracking-widest text-gray-400">Verdict Breakdown</h2>
          {data.verdictBreakdown.length === 0 ? (
            <p className="text-xs text-gray-500">No submissions yet.</p>
          ) : (
            <VerdictBar breakdown={data.verdictBreakdown} />
          )}
        </div>

        <div className="grid gap-6">
          <div className="rounded-2xl border border-white/10 bg-[#141414] p-6">
            <h2 className="mb-4 text-xs font-bold uppercase tracking-widest text-gray-400">Most Attempted Problems</h2>
            {data.topAttemptedProblems.length === 0 ? (
              <p className="text-xs text-gray-500">No submissions yet.</p>
            ) : (
              <TopList items={data.topAttemptedProblems} countKey="attempts" countLabel="attempts" />
            )}
          </div>
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-white/10 bg-[#141414] p-6">
        <h2 className="mb-4 text-xs font-bold uppercase tracking-widest text-gray-400">Most Solved Problems</h2>
        {data.topSolvedProblems.length === 0 ? (
          <p className="text-xs text-gray-500">No accepted submissions yet.</p>
        ) : (
          <TopList items={data.topSolvedProblems} countKey="solves" countLabel="solves" />
        )}
      </div>
    </div>
  );
}

export default AdminAnalytics;
