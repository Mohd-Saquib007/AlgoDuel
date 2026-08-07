import { useEffect, useRef, useState } from "react";

const SCRAMBLE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!<>-_\\/[]{}—=+*^?#";

function prefersReducedMotion() {
  return typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

// Cycles random characters, "locking in" the real text left-to-right —
// the classic terminal decrypt/decode effect. Falls back to plain text
// instantly for prefers-reduced-motion or non-browser environments.
function useScramble(text, { frameMs = 28, lockStep = 1 } = {}) {
  const [display, setDisplay] = useState(text);
  const frameRef = useRef(null);
  const lockedRef = useRef(text.length);

  const run = () => {
    if (prefersReducedMotion()) {
      setDisplay(text);
      return;
    }
    clearInterval(frameRef.current);
    lockedRef.current = 0;

    frameRef.current = setInterval(() => {
      lockedRef.current += lockStep;
      const locked = lockedRef.current;

      if (locked >= text.length) {
        setDisplay(text);
        clearInterval(frameRef.current);
        return;
      }

      const next = text
        .split("")
        .map((char, i) => {
          if (char === " ") return " ";
          if (i < locked) return char;
          return SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
        })
        .join("");

      setDisplay(next);
    }, frameMs);
  };

  useEffect(() => () => clearInterval(frameRef.current), []);

  return { display, run };
}

// Scrambles into view on mount.
export function ScrambleReveal({ text, as: Tag = "span", className = "", frameMs, lockStep, delay = 0, ...rest }) {
  const { display, run } = useScramble(text, { frameMs, lockStep });

  useEffect(() => {
    const t = setTimeout(run, delay);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, delay]);

  return <Tag className={className} {...rest}>{display}</Tag>;
}

// Re-scrambles every time the pointer enters — for labels/nav items you
// want to feel alive on hover without re-running constantly.
export function ScrambleOnHover({ text, as: Tag = "span", className = "", frameMs, lockStep, ...rest }) {
  const { display, run } = useScramble(text, { frameMs, lockStep });

  return (
    <Tag className={className} onMouseEnter={run} onFocus={run} {...rest}>
      {display}
    </Tag>
  );
}
