import { useEffect, useState } from "react";
import TournamentCard from "../../components/tournament/TournamentCard";
import { getTournaments } from "../../api/tournament";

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

function toCardProps(tournament) {
  const base = {
    title: tournament.title,
    slug: tournament.slug,
    status: tournament.status,
    format: tournament.format,
    matchDurationSeconds: tournament.settings?.matchDurationSeconds,
    duration: formatDuration(tournament.startTime, tournament.endTime),
  };
  if (tournament.status === "live") {
    return { ...base, date: "Live Now", buttonText: "Enter Arena" };
  }
  if (tournament.status === "ended") {
    return { ...base, date: formatDate(tournament.startTime), buttonText: "View Results" };
  }
  return { ...base, date: formatDate(tournament.startTime), buttonText: "View Details" };
}

function TournamentSection({ title, tournaments }) {
  if (tournaments.length === 0) return null;
  return (
    <section className="mt-16">
      <h2 className="text-3xl font-bold">{title}</h2>
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        {tournaments.map((tournament) => (
          <TournamentCard key={tournament.slug} {...toCardProps(tournament)} />
        ))}
      </div>
    </section>
  );
}

function Tournaments() {
  const [tournaments, setTournaments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    getTournaments()
      .then((res) => setTournaments(res.data || []))
      .catch(() => setError("Couldn't load tournaments right now."))
      .finally(() => setLoading(false));
  }, []);

  const upcoming = tournaments.filter((t) => t.status === "upcoming");
  const live = tournaments.filter((t) => t.status === "live");
  const past = tournaments.filter((t) => t.status === "ended");

  return (
    <div className="min-h-screen bg-[#1E1E1E] px-6 py-10 text-white">
      <div className="mx-auto max-w-7xl">
        <h1 className="text-5xl font-bold">Tournaments</h1>

        <p className="mt-4 max-w-2xl text-lg text-gray-400">
          Jump into an Arena Tournament and get paired into back-to-back 1v1 duels for the whole event — win, get
          re-matched instantly, chain a streak for bonus points, and climb a leaderboard that updates live.
        </p>

        {loading ? (
          <p className="mt-16 text-gray-500">Loading tournaments...</p>
        ) : error ? (
          <p className="mt-16 text-red-400">{error}</p>
        ) : tournaments.length === 0 ? (
          <p className="mt-16 text-gray-500">No tournaments scheduled yet — check back soon.</p>
        ) : (
          <>
            <TournamentSection title="Live Arenas" tournaments={live} />
            <TournamentSection title="Upcoming Tournaments" tournaments={upcoming} />
            <TournamentSection title="Past Tournaments" tournaments={past} />
          </>
        )}
      </div>
    </div>
  );
}

export default Tournaments;
