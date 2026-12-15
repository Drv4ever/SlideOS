import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Image as ImageIcon,
  Loader2,
  Quote,
  Square,
} from "lucide-react";
import { toast } from "sonner";
import { LOCAL_AGENT_NAMES } from "./contracts";
import { agentStepLabel, summarizeSteps, unrecoveredFailures } from "./agentStepLabel";
import { AgentMark } from "./AgentMark";
import { TurnReviewRow } from "./TurnReviewRow";

function renderInline(text) {
  const parts = String(text || "").split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="italic text-zinc-100">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 rounded bg-zinc-800 text-orange-300 font-mono text-[11px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function AgentMarkdown({ text }) {
  const lines = String(text || "").split(/\r?\n/);
  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-zinc-200">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;

        if (/^#{1,3}\s+/.test(trimmed)) {
          return (
            <p key={i} className="font-semibold text-white pt-1">
              {renderInline(trimmed.replace(/^#{1,3}\s+/, ""))}
            </p>
          );
        }
        if (/^[-*•]\s+/.test(trimmed)) {
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-orange-400 shrink-0" />
              <span>{renderInline(trimmed.replace(/^[-*•]\s+/, ""))}</span>
            </div>
          );
        }
        const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={i} className="flex items-start gap-1.5 pl-1">
              <span className="text-orange-400 font-semibold shrink-0">{numMatch[1]}</span>
              <span>{renderInline(numMatch[2])}</span>
            </div>
          );
        }
        return <p key={i}>{renderInline(trimmed)}</p>;
      })}
    </div>
  );
}

function StepGroup({ steps = [], live = false }) {
  const [expanded, setExpanded] = useState(live);

  useEffect(() => {
    if (live) setExpanded(true);
  }, [live]);

  if (steps.length === 0) return null;

  const summary = summarizeSteps(steps);
  const anyRunning = steps.some((s) => s.status === "running");
  const failures = unrecoveredFailures(steps);

  return (
    <div className="my-1.5 rounded-xl border border-zinc-800/90 bg-zinc-950/75 overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[11px] text-zinc-300 hover:text-white cursor-pointer"
      >
        {expanded ? (
          <ChevronDown className="w-3 h-3 text-zinc-500 shrink-0" />
        ) : (
          <ChevronRight className="w-3 h-3 text-zinc-500 shrink-0" />
        )}
        {anyRunning ? (
          <Loader2 className="w-3 h-3 text-orange-400 animate-spin shrink-0" />
        ) : failures.length > 0 ? (
          <AlertCircle className="w-3 h-3 text-rose-400 shrink-0" />
        ) : (
          <Check className="w-3 h-3 text-emerald-400 shrink-0" />
        )}
        <span className="truncate text-left flex-1">{summary}</span>
      </button>

      {expanded && (
        <ul className="border-t border-zinc-800/70 px-2.5 py-1.5 space-y-1 text-[11px]">
          {steps.map((step) => (
            <li key={step.id} className="flex items-start gap-2 text-zinc-400">
              {step.status === "running" ? (
                <Loader2 className="w-3 h-3 text-orange-400 animate-spin mt-0.5 shrink-0" />
              ) : step.status === "failed" ? (
                <AlertCircle className="w-3 h-3 text-rose-400 mt-0.5 shrink-0" />
              ) : (
                <Check className="w-3 h-3 text-emerald-400 mt-0.5 shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <div className="text-zinc-300 truncate">{agentStepLabel(step)}</div>
                {step.error && <div className="text-[10px] text-rose-400">{step.error}</div>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function groupTurnItems(items = []) {
  const blocks = [];
  for (const item of items) {
    if (item.kind === "text") {
      const prev = blocks[blocks.length - 1];
      if (prev?.kind === "text") {
        prev.text += `\n\n${item.text}`;
      } else {
        blocks.push({ kind: "text", text: item.text });
      }
    } else if (item.kind === "step") {
      const prev = blocks[blocks.length - 1];
      if (prev?.kind === "steps") {
        prev.steps.push(item.step);
      } else {
        blocks.push({ kind: "steps", steps: [item.step] });
      }
    }
  }
  return blocks;
}

function formatDuration(startedAt, endedAt) {
  if (!startedAt || !endedAt) return "";
  const sec = Math.max(0, Math.round((endedAt - startedAt) / 1000));
  return sec < 60 ? `${sec}s` : `${Math.floor(sec / 60)}m ${String(sec % 60).padStart(2, "0")}s`;
}

export function TurnRequest({ turn }) {
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="rounded-2xl bg-gradient-to-r from-orange-600 to-amber-600 text-white px-3.5 py-2.5 text-xs max-w-[90%] shadow-sm space-y-2">
        {turn.selection?.text && (
          <div className="flex items-start gap-1.5 rounded-lg bg-black/20 px-2 py-1 text-[11px] text-white/90">
            <Quote className="w-3 h-3 mt-0.5 shrink-0 opacity-80" />
            <span className="line-clamp-2">{turn.selection.text}</span>
          </div>
        )}

        {Array.isArray(turn.attachments) && turn.attachments.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {turn.attachments.map((att) => {
              const src = att.thumbDataUrl || att.dataUrl;
              return (
                <div
                  key={att.id || att.name}
                  className="flex items-center gap-1.5 rounded-lg bg-black/20 border border-white/15 p-1 max-w-[170px]"
                >
                  {src ? (
                    <img
                      src={src}
                      alt={att.name}
                      className="w-8 h-8 rounded object-cover shrink-0"
                    />
                  ) : (
                    <ImageIcon className="w-4 h-4 text-white/80 shrink-0" />
                  )}
                  <span className="text-[10px] truncate pr-1">{att.name}</span>
                </div>
              );
            })}
          </div>
        )}

        <p className="whitespace-pre-wrap leading-relaxed">{turn.prompt}</p>
      </div>
    </div>
  );
}

export function TurnReply({ turn }) {
  const blocks = groupTurnItems(turn.items || []);
  const allSteps = (turn.items || []).filter((i) => i.kind === "step").map((i) => i.step);
  const failures = unrecoveredFailures(allSteps);
  const isRunning = turn.status === "running";
  const editCount = turn.changes?.length || 0;
  const elapsed = formatDuration(turn.startedAt, turn.endedAt);

  const replyText = (turn.items || [])
    .filter((i) => i.kind === "text")
    .map((i) => i.text)
    .join("\n\n");

  const statusText = [
    turn.status === "cancelled"
      ? "Stopped"
      : turn.status === "failed"
        ? "Failed"
        : failures.length > 0
          ? `Finished with ${failures.length} failed step(s)`
          : "Done",
    elapsed,
    editCount > 0 ? `${editCount} ${editCount === 1 ? "slide" : "slides"} updated` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="group flex flex-col items-start">
      <div className="flex items-center gap-1.5 mb-1 text-[11px] font-medium text-zinc-300">
        <AgentMark agent={turn.agent} />
        <span>{LOCAL_AGENT_NAMES[turn.agent] || turn.agent}</span>
      </div>

      <div className="w-full rounded-2xl bg-zinc-900 border border-zinc-800/80 px-3.5 py-2.5 text-zinc-200">
        {blocks.length === 0 && isRunning && (
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <Loader2 className="w-3.5 h-3.5 text-orange-400 animate-spin" />
            <span>Connecting to {LOCAL_AGENT_NAMES[turn.agent]}…</span>
          </div>
        )}

        {blocks.map((block, idx) =>
          block.kind === "text" ? (
            <AgentMarkdown key={idx} text={block.text} />
          ) : (
            <StepGroup key={idx} steps={block.steps} live={isRunning && idx === blocks.length - 1} />
          )
        )}

        {turn.error && (
          <div className="mt-2 rounded-lg border border-rose-500/30 bg-rose-950/30 px-2.5 py-1.5 text-[11px] text-rose-300 flex items-start gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{turn.error}</span>
          </div>
        )}

        {!isRunning && (
          <>
            <TurnReviewRow turn={turn} />
            <div className="mt-2 pt-1.5 border-t border-zinc-800/70 flex items-center justify-between text-[10px] text-zinc-500">
              <span className="inline-flex items-center gap-1">
                {turn.status === "cancelled" ? (
                  <Square className="w-2.5 h-2.5 fill-current" />
                ) : turn.status === "failed" || failures.length > 0 ? (
                  <AlertCircle className="w-3 h-3 text-rose-400" />
                ) : (
                  <Check className="w-3 h-3 text-emerald-400" />
                )}
                {statusText}
              </span>
              {replyText && (
                <button
                  type="button"
                  aria-label="Copy response"
                  onClick={() => {
                    void navigator.clipboard?.writeText(replyText).then(
                      () => toast.success("Copied response"),
                      () => {}
                    );
                  }}
                  className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 p-1 text-zinc-400 hover:text-white transition-opacity cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
