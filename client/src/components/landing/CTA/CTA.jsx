import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import Container from "../../layout/Container";
import { useAuth } from "../../../context/AuthContext";
import { ScrambleReveal } from "../ScrambleText";
import "../terminal.css";

function CTA() {
  const navigate = useNavigate();
  const { isAuthenticated: isLoggedIn } = useAuth();

  return (
    <section className="bg-[#0A0A0A] py-24 sm:py-32">
      <Container>
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.5 }}
          className="rounded-xl border border-white/10 bg-black/60 px-6 py-14 text-center sm:px-16"
        >
          <ScrambleReveal
            as="h2"
            text="READY_TO_DUEL?"
            className="block font-mono text-3xl font-black uppercase tracking-tight text-[#EDEDED] sm:text-5xl"
          />

          <p className="mx-auto mt-5 max-w-xl font-mono text-sm leading-relaxed text-[#9aa39c]">
            No lobbies, no waiting rooms. Queue up, get matched, and find out if your solution
            compiles faster than theirs.
          </p>

          <button
            onClick={() => navigate(isLoggedIn ? "/battle" : "/register")}
            className="glitch-on-hover mx-auto mt-10 flex w-full max-w-sm items-center justify-center gap-2 rounded border border-[#A3FF12]/40 bg-[#A3FF12] px-6 py-4 font-mono text-sm font-bold uppercase tracking-wide text-black transition hover:shadow-[0_0_30px_rgba(163,255,18,0.25)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3FF12]/60"
          >
            <span className="text-black/60">$</span> algoduel register --start-now
          </button>
        </motion.div>
      </Container>
    </section>
  );
}

export default CTA;
