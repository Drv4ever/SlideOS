import React, { useState } from "react";
import { Pause, Pencil, Play, Trash2, Check, X } from "lucide-react";

/**
 * Displays messages queued behind an active run, supporting inline edit,
 * removal, and resuming after Stop paused the queue.
 */
export function AgentComposerTray({
  queue = [],
  queuePaused = false,
  onEdit,
  onRemove,
  onResume,
}) {
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState("");

  if (queue.length === 0) return null;

  return (
    <div className="mb-2 rounded-xl border border-zinc-800 bg-zinc-950/80 divide-y divide-zinc-800/80 overflow-hidden">
      {queuePaused && (
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-amber-950/30 text-[11px] text-amber-200">
          <span className="flex items-center gap-1.5">
            <Pause className="w-3 h-3 text-amber-400" />
            Queue paused ({queue.length} waiting)
          </span>
          <button
            type="button"
            onClick={onResume}
            className="inline-flex items-center gap-1 rounded-md bg-amber-600 hover:bg-amber-500 px-2 py-0.5 text-[10px] font-medium text-white cursor-pointer"
          >
            <Play className="w-2.5 h-2.5 fill-current" />
            Resume
          </button>
        </div>
      )}

      {queue.map((item, idx) => (
        <div key={item.id} className="flex items-start gap-2 px-2.5 py-1.5 text-xs">
          <span className="text-[10px] font-mono text-zinc-500 mt-0.5 shrink-0">
            #{idx + 1}
          </span>
          {editingId === item.id ? (
            <div className="flex-1 flex items-center gap-1.5">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    onEdit(item.id, draft);
                    setEditingId(null);
                  } else if (e.key === "Escape") {
                    setEditingId(null);
                  }
                }}
                autoFocus
                className="flex-1 bg-zinc-900 border border-zinc-700 rounded px-2 py-0.5 text-xs text-white outline-none"
              />
              <button
                type="button"
                aria-label="Save queued message"
                onClick={() => {
                  onEdit(item.id, draft);
                  setEditingId(null);
                }}
                className="p-1 text-emerald-400 hover:text-emerald-300 cursor-pointer"
              >
                <Check className="w-3 h-3" />
              </button>
              <button
                type="button"
                aria-label="Cancel editing queued message"
                onClick={() => setEditingId(null)}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ) : (
            <>
              <p className="flex-1 min-w-0 truncate text-zinc-300">{item.prompt}</p>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  aria-label="Edit queued message"
                  onClick={() => {
                    setEditingId(item.id);
                    setDraft(item.prompt);
                  }}
                  className="p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  aria-label="Remove queued message"
                  onClick={() => onRemove(item.id)}
                  className="p-1 text-zinc-500 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </>
          )}
        </div>
      ))}
    </div>
  );
}
