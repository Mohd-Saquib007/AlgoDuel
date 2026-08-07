import { motion } from "framer-motion";
import Container from "../../layout/Container";
import "../terminal.css";

const SEQUENCE = [
  {
    cmd: "algoduel queue --join",
    out: [
      { text: "searching for an opponent within your rating band...", tone: "muted" },
      { text: "match found in 4.2s", tone: "accent" },
    ],
  },
  {
    cmd: "algoduel duel --accept",
    out: [
      { text: "room_a1b2c3 opened — problem assigned", tone: "muted" },
      { text: "clock started: 15:00", tone: "accent" },
    ],
  },
  {
    cmd: "algoduel submit --file solution.cpp",
    out: [
      { text: "compiling... running 12 test cases...", tone: "muted" },
      { text: "verdict: ACCEPTED (4/4 passed)", tone: "accent" },
    ],
  },
  {
    cmd: "algoduel status --me",
    out: [
      { text: "rating: 1284 -> 1302  (+18)", tone: "accent" },
      { text: "rank: #412 global", tone: "muted" },
    ],
  },
];

function HowItWorks() {
  return (
    <section className="border-y border-white/5 bg-[#0D0D0D] py-24 sm:py-32" id="how-it-works">
      <Container>
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.5 }}
          className="text-center"
        >
          <p className="font-mono text-[11px] uppercase tracking-widest text-[#5c6a5f]">
            man algoduel — SECTION 2: WALKTHROUGH
          </p>
          <h2 className="mt-3 font-mono text-3xl font-black uppercase tracking-tight text-[#EDEDED] sm:text-4xl">
            One Duel, Four Commands
          </h2>
        </motion.div>

        <div className="mx-auto mt-16 max-w-3xl overflow-hidden rounded-xl border border-white/10 bg-black/60 shadow-2xl shadow-black/50">
          <div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-3">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-yellow-500/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-green-500/70" />
            <span className="ml-3 font-mono text-[10px] uppercase tracking-widest text-[#5c6a5f]">
              session.log
            </span>
          </div>

          <div className="space-y-6 p-6 font-mono text-[13px] leading-relaxed sm:p-8">
            {SEQUENCE.map((step, i) => (
              <motion.div
                key={step.cmd}
                initial={{ opacity: 0, y: 8 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-40px" }}
                transition={{ duration: 0.4, delay: i * 0.08 }}
              >
                <div className="flex gap-2 text-[#EDEDED]">
                  <span className="shrink-0 text-[#A3FF12]">$</span>
                  <span>{step.cmd}</span>
                </div>
                {step.out.map((line, j) => (
                  <div
                    key={j}
                    className={`pl-4 ${line.tone === "accent" ? "text-[#A3FF12]" : "text-[#5c6a5f]"}`}
                  >
                    {line.text}
                  </div>
                ))}
              </motion.div>
            ))}
            <div className="flex items-center gap-2 text-[#EDEDED]">
              <span className="text-[#A3FF12]">$</span>
              <span className="terminal-cursor" />
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}

export default HowItWorks;
