import React, { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  RotateCcw,
} from "lucide-react";
import { getSlideBridge } from "./slideBridge";
import { useLocalAgentStore } from "./localAgentStore";
import { describeSlideDiff, slideCountLabel } from "./turnChanges";

const KIND_BADGE = Object.freeze({
  added: { label: "Added", cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
  changed: { label: "Edited", cls: "bg-orange-500/15 text-orange-300 border-orange-500/30" },
  removed: { label: "Removed", cls: "bg-rose-500/15 text-rose-300 border-rose-500/30" },
});

const SETTLED_LABEL = Object.freeze({
  accepted: "Kept",
  undone: "Undone",
  "partly-undone": "Undone, with manual edits kept",
});

function DiffTicks({ added, changed, removed }) {
  return (
    <span className="inline-flex items-center gap-1 font-mono text-[10px] shrink-0">
      {added > 0 && <span className="text-emerald-400">+{added}</span>}
      {changed > 0 && <span className="text-orange-400">~{changed}</span>}
      {removed > 0 && <span className="text-rose-400">-{removed}</span>}
    </span>
  );
}

/**
 * Underleaf-parity per-turn diff review card with proportional ticks,
 * expandable field diffs, click-to-jump to slides, and selective Undo / Accept.
 */
export function TurnReviewRow({ turn }) {
  const acceptTurn = useLocalAgentStore((s) => s.acceptTurn);
  const undoTurn = useLocalAgentStore((s) => s.undoTurn);
  const running = useLocalAgentStore((s) => s.running);
  const [expanded, setExpanded] = useState(false);

  const changes = useMemo(() => turn.changes ?? [], [turn.changes]);
  const counts = useMemo(() => {
    let added = 0;
    let changed = 0;
    let removed = 0;
    for (const c of changes) {
      if (c.kind === "added") added += 1;
      else if (c.kind === "removed") removed += 1;
      else changed += 1;
    }
    return { added, changed, removed };
  }, [changes]);

  if (changes.length === 0) {
    if (!turn.reviewNote) return null;
    return (
      <div className="mt-2 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-[11px] text-zinc-400">
        {turn.reviewNote}
      </div>
    );
  }

  const pending = turn.review === "pending";
  const firstLiveChange = changes.find((c) => c.kind !== "removed");

  return (
    <div className="mt-2.5 flex flex-col overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950/85">
      <div className="flex items-center gap-2 px-3 py-2">
        <DiffTicks added={counts.added} changed={counts.changed} removed={counts.removed} />
        <button
          type="button"
          title="Jump to changed slide"
          onClick={() => {
            if (firstLiveChange) getSlideBridge()?.jumpTo?.(firstLiveChange.id);
          }}
          className="min-w-0 truncate text-left text-[11px] font-medium text-zinc-200 hover:text-orange-300 transition-colors cursor-pointer"
        >
          Changed {slideCountLabel(changes.length)}
        </button>

        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="ml-auto inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer"
        >
          <span>{expanded ? "Hide" : "Diff"}</span>
          <ChevronDown
            className={`w-3 h-3 transition-transform duration-150 ${expanded ? "rotate-180" : ""}`}
          />
        </button>
      </div>

      {expanded && (
        <div className="border-t border-zinc-800/80 bg-zinc-900/50 px-3 py-2 space-y-2 max-h-56 overflow-y-auto">
          {changes.map((change) => {
            const badge = KIND_BADGE[change.kind] || KIND_BADGE.changed;
            const slideNum = (Number(change.index) || 0) + 1;
            const title =
              change.after?.heading || change.before?.heading || `Slide ${slideNum}`;
            const fieldDiffs = describeSlideDiff(change);

            return (
              <div
                key={`${change.id}-${change.kind}`}
                className="rounded-lg border border-zinc-800/90 bg-zinc-950/80 p-2 space-y-1.5 text-[11px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`px-1.5 py-0.2 rounded border text-[9px] font-medium shrink-0 ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                    <span className="truncate font-medium text-zinc-200">
                      Slide {slideNum}: {title}
                    </span>
                  </div>
                  {change.kind !== "removed" && (
                    <button
                      type="button"
                      onClick={() => getSlideBridge()?.jumpTo?.(change.id)}
                      className="inline-flex items-center gap-0.5 text-[10px] text-orange-300 hover:text-orange-200 shrink-0 cursor-pointer"
                    >
                      Jump <ArrowUpRight className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {fieldDiffs.map((f) => (
                  <div key={f.label} className="text-[10px] space-y-0.5 pl-1 border-l border-zinc-800">
                    <span className="text-zinc-500 font-medium">{f.label}</span>
                    {f.before && (
                      <div className="text-rose-300/80 line-through truncate">
                        {f.before}
                      </div>
                    )}
                    {f.after && (
                      <div className="text-emerald-300/90 truncate">{f.after}</div>
                    )}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {pending ? (
        <div className="flex items-center justify-end gap-1.5 border-t border-zinc-800/80 px-3 py-1.5 bg-zinc-900/40">
          <button
            type="button"
            disabled={running}
            onClick={() => undoTurn(turn.id)}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800 hover:text-white disabled:opacity-45 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Undo
          </button>
          <button
            type="button"
            disabled={running}
            onClick={() => acceptTurn(turn.id)}
            className="inline-flex items-center gap-1 rounded-md bg-emerald-600/90 hover:bg-emerald-500 px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-45 cursor-pointer"
          >
            <Check className="w-3 h-3" />
            Accept
          </button>
        </div>
      ) : (
        <div className="border-t border-zinc-800/80 px-3 py-1.5 text-[10px] text-zinc-400 flex items-center justify-between gap-2">
          <span>{SETTLED_LABEL[turn.review] || "Reviewed"}</span>
          {turn.reviewNote && <span className="text-zinc-500 truncate">{turn.reviewNote}</span>}
        </div>
      )}
    </div>
  );
}
