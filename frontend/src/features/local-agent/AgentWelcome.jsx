import React, { useEffect } from "react";
import {
  ArrowRight,
  Clock,
  FileText,
  LayoutGrid,
  Sparkles,
  Wand2,
  Zap,
} from "lucide-react";
import { AgentSetupList } from "./AgentSetup";

export const DECK_IDEAS = [
  { text: "Audit the full deck and fix weak layouts", icon: Wand2 },
  { text: "Make slide headings punchier and outcome-driven", icon: Zap },
  { text: "Convert the active slide into a 3-step timeline", icon: Clock },
  { text: "Write presenter speaker notes for every slide", icon: FileText },
];

export const SELECTION_IDEAS = [
  { text: "Make this selection shorter and punchier", icon: Zap },
  { text: "Restructure this into a stat-grid layout", icon: LayoutGrid },
  { text: "Rewrite this in executive investor tone", icon: Sparkles },
  { text: "Add concise speaker notes for this slide", icon: FileText },
];

export function AgentWelcome({ hasSelection = false, onPick }) {
  const ideas = hasSelection ? SELECTION_IDEAS : DECK_IDEAS;

  useEffect(() => {
    const onKeyDown = (e) => {
      const target = e.target;
      if (!target || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const idx = Number(e.key) - 1;
      if (Number.isInteger(idx) && idx >= 0 && idx < ideas.length) {
        e.preventDefault();
        onPick(ideas[idx].text);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [ideas, onPick]);

  return (
    <div className="flex flex-col justify-center min-h-full py-4 space-y-5">
      <div className="text-center space-y-1.5 px-2">
        <h3 className="text-sm font-semibold text-white">
          {hasSelection ? "What should change here?" : "What should we work on?"}
        </h3>
        <p className="text-xs text-zinc-400 leading-relaxed">
          {hasSelection
            ? "Your canvas selection is attached below. Ask for a rewrite, layout change, or polish."
            : "Your local AI assistant edits slides live via SlideOS MCP tools, with per-turn diff review and Undo."}
        </p>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 divide-y divide-zinc-800/80 overflow-hidden">
        {ideas.map(({ text, icon: Icon }, idx) => (
          <button
            key={text}
            type="button"
            onClick={() => onPick(text)}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 text-left text-xs text-zinc-200 hover:bg-zinc-800/70 transition-colors cursor-pointer group"
          >
            <Icon className="w-3.5 h-3.5 text-orange-400 shrink-0" />
            <span className="flex-1 truncate">{text}</span>
            <span className="text-[10px] font-mono text-zinc-500 group-hover:text-zinc-300">
              {idx + 1}
            </span>
            <ArrowRight className="w-3 h-3 text-zinc-500 opacity-0 group-hover:opacity-100 transition-opacity" />
          </button>
        ))}
      </div>
    </div>
  );
}

export function AgentOnboarding({ discovery = null, onReady }) {
  const handleReadyChange = (ready) => {
    if (ready) onReady?.();
  };

  return (
    <div className="flex flex-col justify-center min-h-full py-4 space-y-4">
      <div className="text-center space-y-1.5 px-2">
        <h3 className="text-sm font-semibold text-white">Connect a local AI assistant</h3>
        <p className="text-xs text-zinc-400 leading-relaxed">
          SlideOS Copilot uses Claude, Codex, Antigravity, or OpenCode installed on your PC with your own login.
        </p>
      </div>
      <AgentSetupList discovery={discovery} onReadyChange={handleReadyChange} />
    </div>
  );
}
