import { Calendar, Clock, Swords, Zap } from "lucide-react";
import { Link } from "react-router-dom";

const STATUS_LABEL = {
  upcoming: "Upcoming",
  live: "Live",
  ended: "Ended",
};

const FORMAT_LABEL = {
  arena: "Arena",
};

function TournamentCard({ title, slug, status, format, date, duration, matchDurationSeconds, buttonText }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#252526] p-6 transition-all duration-300 hover:border-[#A3FF12]/40 hover:-translate-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-[#A3FF12]/10 px-3 py-1 text-sm text-[#A3FF12]">
          {STATUS_LABEL[status] || status}
        </span>
        <span className="flex items-center gap-1 rounded-full bg-white/5 px-3 py-1 text-sm text-gray-300">
          <Zap size={14} /> {FORMAT_LABEL[format] || format}
        </span>
      </div>

      <h2 className="mt-5 text-2xl font-bold">
        {title}
      </h2>

      <div className="mt-6 space-y-3">
        <div className="flex items-center gap-3 text-gray-400">
          <Calendar size={18} />
          {date}
        </div>

        <div className="flex items-center gap-3 text-gray-400">
          <Clock size={18} />
          {duration}
        </div>

        <div className="flex items-center gap-3 text-gray-400">
          <Swords size={18} />
          Live duels — {Math.round((matchDurationSeconds || 300) / 60)} min each
        </div>
      </div>

      <Link
        to={`/tournaments/${slug}`}
        className="mt-8 inline-flex rounded-xl bg-[#A3FF12] px-6 py-3 font-semibold text-black transition hover:brightness-110"
      >
        {buttonText}
      </Link>
    </div>
  );
}

export default TournamentCard;
