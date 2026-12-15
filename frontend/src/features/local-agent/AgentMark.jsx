import React from "react";

const BADGE_STYLES = Object.freeze({
  claude: {
    letter: "C",
    bg: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  },
  codex: {
    letter: "X",
    bg: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  },
  antigravity: {
    letter: "A",
    bg: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  },
  opencode: {
    letter: "O",
    bg: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  },
});

export function AgentMark({ agent, size = "sm", className = "" }) {
  const meta = BADGE_STYLES[agent] || {
    letter: "?",
    bg: "bg-zinc-800 text-zinc-300 border-zinc-700",
  };
  const dim = size === "md" ? "w-7 h-7 text-xs" : "w-4 h-4 text-[10px]";
  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center rounded-md border font-semibold shrink-0 select-none ${dim} ${meta.bg} ${className}`}
    >
      {meta.letter}
    </span>
  );
}
