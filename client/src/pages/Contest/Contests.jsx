import { useEffect, useState } from "react";
import ContestCard from "../../components/contest/ContestCard";
import { getContests } from "../../api/contest";

function formatDate(iso) {
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
}

function formatDuration(startIso, endIso) {
  const ms = new Date(endIso) - new Date(startIso);
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.round((ms % 3600000) / 60000);
  if (hours > 0) return `${hours}h ${minutes > 0 ? `${minutes}m` : ""}`.trim();
  return `${minutes} Minutes`;
}

function toCardProps(contest) {
  const base = {
    title: contest.title,
    slug: contest.slug,
    status: contest.status,
    problemCount: contest.problemCount,
    duration: formatDuration(contest.startTime, contest.endTime),
  };
  if (contest.status === "live") {
    return { ...base, date: "Live Now", buttonText: "Enter Contest" };
  }
  if (contest.status === "ended") {
    return { ...base, date: formatDate(contest.startTime), buttonText: "View Results" };
  }
  return { ...base, date: formatDate(contest.startTime), buttonText: "View Details" };
}

function ContestSection({ title, contests }) {
  if (contests.length === 0) return null;
  return (
    <section className="mt-16">
      <h2 className="text-3xl font-bold">{title}</h2>
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        {contests.map((contest) => (
          <ContestCard key={contest.slug} {...toCardProps(contest)} />
        ))}
      </div>
    </section>
  );
}

function Contests() {
  const [contests, setContests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    getContests()
      .then((res) => setContests(res.data || []))
      .catch(() => setError("Couldn't load contests right now."))
      .finally(() => setLoading(false));
  }, []);

  const upcoming = contests.filter((c) => c.status === "upcoming");
  const live = contests.filter((c) => c.status === "live");
  const past = contests.filter((c) => c.status === "ended");

  return (
    <div className="min-h-screen bg-[#1E1E1E] px-6 py-10 text-white">
      <div className="mx-auto max-w-7xl">
        <h1 className="text-5xl font-bold">Contests</h1>

        <p className="mt-4 max-w-2xl text-lg text-gray-400">
          Participate in coding contests, improve your rating, and compete against developers around the globe.
        </p>

        {loading ? (
          <p className="mt-16 text-gray-500">Loading contests...</p>
        ) : error ? (
          <p className="mt-16 text-red-400">{error}</p>
        ) : contests.length === 0 ? (
          <p className="mt-16 text-gray-500">No contests scheduled yet — check back soon.</p>
        ) : (
          <>
            <ContestSection title="Live Contests" contests={live} />
            <ContestSection title="Upcoming Contests" contests={upcoming} />
            <ContestSection title="Past Contests" contests={past} />
          </>
        )}
      </div>
    </div>
  );
}

export default Contests;
