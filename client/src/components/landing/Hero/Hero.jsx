import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Terminal } from "lucide-react";
import Container from "../../layout/Container";
import { useAuth } from "../../../context/AuthContext";
import { getPublicStats } from "../../../api/stats";
import { ScrambleReveal, ScrambleOnHover } from "../ScrambleText";
import "../terminal.css";

const BOOT_LINES = [
  "> initializing arena_kernel ...",
  "> loading language runtimes: cpp, python, javascript, java ... OK",
  "> matchmaking_engine ... ONLINE",
  "> status: ready for combat",
];

function BootSequence() {
  const reduceMotion = useReducedMotion();
  const [visibleCount, setVisibleCount] = useState(reduceMotion ? BOOT_LINES.length : 0);

  useEffect(() => {
    if (reduceMotion) return;
    if (visibleCount >= BOOT_LINES.length) return;
    const t = setTimeout(() => setVisibleCount((c) => c + 1), 260);
    return () => clearTimeout(t);
  }, [visibleCount, reduceMotion]);

  return (
    <div className="font-mono text-[11px] leading-relaxed text-[#5c6a5f] space-y-0.5">
      {BOOT_LINES.slice(0, visibleCount).map((line, i) => (
        <div key={i}>{line}</div>
      ))}
    </div>
  );
}

function StatReadout({ label, value, loading }) {
  return (
    <div className="border-l border-[#A3FF12]/20 pl-3">
      <div className="text-[10px] uppercase tracking-widest text-[#5c6a5f]">{label}</div>
      <div className="font-mono text-lg font-bold text-[#A3FF12] tabular-nums">
        {loading ? "—" : value.toLocaleString()}
      </div>
    </div>
  );
}

function DuelPane({ label, sublabel, accent }) {
  return (
    <div className="group flex-1 rounded-lg border border-white/10 bg-black/40 p-4 transition-colors hover:border-var(--dp-accent)" style={{ "--dp-accent": accent }}>
      <div className="flex items-center justify-between text-[10px] uppercase tracking-widest text-[#5c6a5f]">
        <span>process</span>
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: accent }} />
      </div>
      <ScrambleOnHover
        as="p"
        text={label}
        className="mt-3 block font-mono text-sm font-bold tracking-tight cursor-default"
        style={{ color: accent }}
      />
      <p className="mt-1 text-[10px] font-mono text-[#5c6a5f]">{sublabel}</p>
    </div>
  );
}

function Hero() {
  const navigate = useNavigate();
  const { isAuthenticated: isLoggedIn } = useAuth();
  const [stats, setStats] = useState(null);

  useEffect(() => {
    let cancelled = false;
    getPublicStats()
      .then((res) => {
        if (!cancelled) setStats(res.data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="crt-surface relative overflow-hidden bg-[#0A0A0A] py-24 sm:py-32">
      {/* Background grid — the wireframe of the arena floor */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #EDEDED 1px, transparent 1px), linear-gradient(to bottom, #EDEDED 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />

      <Container>
        <div className="relative grid grid-cols-1 gap-16 lg:grid-cols-12 lg:items-start">
          {/* LEFT — the terminal boot + headline + commands */}
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded border border-[#A3FF12]/20 bg-[#A3FF12]/5 px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-widest text-[#A3FF12]">
              <Terminal size={13} /> guest@algoduel:~$
            </div>

            <div className="mt-6">
              <BootSequence />
            </div>

            <h1 className="mt-6 font-mono text-4xl font-black uppercase leading-[1.05] tracking-tight text-[#EDEDED] sm:text-5xl xl:text-6xl">
              <ScrambleReveal text="BATTLE. CODE. CONQUER." delay={900} frameMs={22} />
              <span className="terminal-cursor text-[#A3FF12]" />
            </h1>

            <p className="mt-6 max-w-lg font-mono text-sm leading-relaxed text-[#9aa39c]">
              Real-time 1v1 coding duels. Same problem, same clock, no mercy.
              Win, and your rating moves — nothing else decides it.
            </p>

            {/* Command-line CTAs */}
            <div className="mt-10 space-y-3 font-mono text-sm">
              <button
                onClick={() => navigate(isLoggedIn ? "/battle" : "/login")}
                className="glitch-on-hover group flex w-full max-w-md items-center gap-2 rounded border border-[#A3FF12]/30 bg-#A3FF12/[0.06] px-4 py-3 text-left text-[#A3FF12] transition hover:bg-#A3FF12/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3FF12]/50 sm:max-w-sm"
              >
                <span className="text-[#5c6a5f]">$</span> algoduel battle --start
              </button>
              <button
                onClick={() => navigate(isLoggedIn ? "/problems" : "/login")}
                className="glitch-on-hover group flex w-full max-w-md items-center gap-2 rounded border border-white/10 bg-white/0.02 px-4 py-3 text-left text-[#9aa39c] transition hover:border-white/20 hover:text-[#EDEDED] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/20 sm:max-w-sm"
              >
                <span className="text-[#5c6a5f]">$</span> algoduel problems --list
              </button>
            </div>

            {/* Live stat readout — real counts, not marketing numbers */}
            <div className="mt-12 grid max-w-md grid-cols-3 gap-4">
              <StatReadout label="operators" value={stats?.operators ?? 0} loading={!stats} />
              <StatReadout label="duels won" value={stats?.battles ?? 0} loading={!stats} />
              <StatReadout label="problems" value={stats?.problems ?? 0} loading={!stats} />
            </div>
          </div>

          {/* RIGHT — the interactive VS panel */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="lg:col-span-5"
          >
            <div className="rounded-xl border border-white/10 bg-[#0D0D0D] shadow-2xl shadow-black/60">
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-500/70" />
                  <span className="h-2.5 w-2.5 rounded-full bg-yellow-500/70" />
                  <span className="h-2.5 w-2.5 rounded-full bg-green-500/70" />
                </div>
                <span className="font-mono text-[10px] uppercase tracking-widest text-[#5c6a5f]">
                  live_arena.sh
                </span>
              </div>

              <div className="space-y-3 p-4">
                <div className="flex gap-3">
                  <DuelPane label="you" sublabel="rating: —" accent="#A3FF12" />
                  <DuelPane label="opponent" sublabel="rating: —" accent="#22d3ee" />
                </div>

                <div className="rounded-lg border border-white/5 bg-black/40 p-4 font-mono text-[11px] leading-relaxed text-[#9aa39c]">
                  <div><span className="text-purple-400">class</span> <span className="text-[#A3FF12]">Solution</span> {"{"}</div>
                  <div className="pl-4"><span className="text-cyan-400">vector&lt;int&gt;</span> <span className="text-yellow-400">solve</span>(<span className="text-cyan-400">vector&lt;int&gt;</span>&amp; nums) {"{"}</div>
                  <div className="pl-8 text-[#5c6a5f]">// both operators, same clock</div>
                  <div className="pl-4">{"}"}</div>
                  <div>{"};"}</div>
                </div>

                <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-widest text-[#5c6a5f]">
                  <span className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-green-400" /> tunnel connected
                  </span>
                  <span>c++17 / utf-8</span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </Container>
    </section>
  );
}

export default Hero;
