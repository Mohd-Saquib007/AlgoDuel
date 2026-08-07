import { motion } from "framer-motion";
import { Swords, Trophy, Terminal, Code2, Users, Zap } from "lucide-react";
import Container from "../../layout/Container";
import "../terminal.css";

const SPECS = [
  {
    num: "01",
    icon: Swords,
    name: "REAL_TIME_DUELS",
    flag: "--mode=ranked",
    description: "Matchmaking pairs you against a live opponent within your Elo band. Same problem, same countdown, first Accepted verdict wins.",
  },
  {
    num: "02",
    icon: Terminal,
    name: "SANDBOXED_JUDGE",
    flag: "--isolate=true",
    description: "Every submission runs inside a resource-capped container: no network, 128MB memory ceiling, 0.5 CPU. Nothing gets out.",
  },
  {
    num: "03",
    icon: Trophy,
    name: "ELO_RATING",
    flag: "--k-factor=dynamic",
    description: "Standard expected-score Elo, K-factor tapers as you play more battles. Win, lose, or time out — your number always moves for a reason.",
  },
  {
    num: "04",
    icon: Code2,
    name: "MULTI_LANG_RUNTIME",
    flag: "--lang=cpp,py,js,java",
    description: "One judge, four runtimes. Write in whichever language you think fastest in — the sandbox and harness adapt to you.",
  },
  {
    num: "05",
    icon: Users,
    name: "SPECTATOR_MODE",
    flag: "--watch=live",
    description: "Active duels are listed publicly. Drop into any live match as a read-only spectator and watch the race in real time.",
  },
  {
    num: "06",
    icon: Zap,
    name: "SERVER_AUTHORITATIVE",
    flag: "--trust=server",
    description: "Timers, verdicts, and rating changes are all decided server-side from your authenticated session — never from anything the client claims.",
  },
];

function Features() {
  return (
    <section className="relative bg-[#0A0A0A] py-24 sm:py-32" id="features">
      <Container>
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.5 }}
          className="border-b border-white/10 pb-8"
        >
          <p className="font-mono text-[11px] uppercase tracking-widest text-[#5c6a5f]">
            man algoduel — SECTION 1: CAPABILITIES
          </p>
          <h2 className="mt-3 font-mono text-3xl font-black uppercase tracking-tight text-[#EDEDED] sm:text-4xl">
            System Specification
          </h2>
        </motion.div>

        <div className="mt-2 divide-y divide-white/5 border-white/5">
          {SPECS.map((spec, i) => {
            const Icon = spec.icon;
            return (
              <motion.div
                key={spec.name}
                initial={{ opacity: 0, x: -12 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ duration: 0.4, delay: (i % 3) * 0.06 }}
                className="group grid grid-cols-[auto_1fr] gap-4 py-6 sm:grid-cols-[3rem_auto_1fr] sm:gap-6 sm:py-7"
              >
                <span className="hidden font-mono text-xs text-[#5c6a5f] sm:block sm:pt-1">
                  {spec.num}
                </span>

                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-white/10 bg-white/0.02 text-[#5c6a5f] transition-colors duration-300 group-hover:border-[#A3FF12]/40 group-hover:text-[#A3FF12]">
                  <Icon size={18} />
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h3 className="font-mono text-sm font-bold tracking-tight text-[#EDEDED]">
                      {spec.name}
                    </h3>
                    <span className="font-mono text-[11px] text-[#A3FF12]/70">{spec.flag}</span>
                  </div>
                  <p className="mt-2 max-w-2xl font-mono text-[13px] leading-relaxed text-[#9aa39c]">
                    {spec.description}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>
      </Container>
    </section>
  );
}

export default Features;
