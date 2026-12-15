import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  ImagePlus,
  Loader2,
  Quote,
  SlidersHorizontal,
  Square,
  X,
} from "lucide-react";
import { Input } from "../../components/ui/input";
import { MAX_CHAT_IMAGES, extractImagesFromClipboard } from "../../utils/imageAttachment";
import { LOCAL_AGENT_NAMES, LOCAL_AGENT_PROMPT_MAX } from "./contracts";
import { agentStepLabel } from "./agentStepLabel";
import { AgentComposerTray } from "./AgentComposerTray";
import { AgentPicker } from "./AgentPicker";

const FOLLOWUP_SUGGESTIONS = [
  "Tighten the bullets on this slide",
  "Switch this slide to a visual layout",
  "Add speaker notes for this slide",
  "Audit the whole deck for flow",
];

function useElapsedSeconds(startedAt, active) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active || !startedAt) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active, startedAt]);
  if (!startedAt) return "0s";
  const sec = Math.max(0, Math.round((now - startedAt) / 1000));
  return sec < 60 ? `${sec}s` : `${Math.floor(sec / 60)}m ${String(sec % 60).padStart(2, "0")}s`;
}

export function AgentComposer({
  draft,
  onDraftChange,
  agents = [],
  agent,
  model,
  effort,
  available = false,
  running = false,
  activeTurn = null,
  hasTurns = false,
  queue = [],
  queuePaused = false,
  selectionPreview = null,
  includeSelection = true,
  onIncludeSelectionChange,
  pendingAttachments = [],
  isProcessingImages = false,
  onAddFiles,
  onRemoveAttachment,
  scope = "all",
  onScopeChange,
  scopeRange = "1-3",
  onScopeRangeChange,
  customInstructions = "",
  onCustomInstructionsChange,
  focusRequest = 0,
  composerRef,
  onPickAgent,
  onEffortChange,
  onSend,
  onStop,
  onEditQueued,
  onRemoveQueued,
  onResumeQueue,
}) {
  const fileInputRef = useRef(null);
  const [showOptions, setShowOptions] = useState(false);
  const [suggestionIdx] = useState(() => Math.floor(Math.random() * FOLLOWUP_SUGGESTIONS.length));

  useEffect(() => {
    if (focusRequest > 0) {
      composerRef?.current?.focus();
    }
  }, [focusRequest, composerRef]);

  const elapsed = useElapsedSeconds(activeTurn?.startedAt, running);
  const lastItem = activeTurn?.items?.[activeTurn.items.length - 1];
  const runningStep = lastItem?.kind === "step" && lastItem.step.status === "running" ? lastItem.step : null;
  const thinkingText = runningStep
    ? agentStepLabel(runningStep)
    : activeTurn?.items?.length
      ? "Thinking"
      : `Starting ${LOCAL_AGENT_NAMES[agent] || agent}`;

  const canSend =
    available &&
    !isProcessingImages &&
    (Boolean(draft.trim()) || pendingAttachments.length > 0);
  const offerTabSuggestion = available && !running && hasTurns && !draft && !pendingAttachments.length;
  const suggestion = FOLLOWUP_SUGGESTIONS[suggestionIdx];

  const handleKeyDown = (e) => {
    if (e.key === "Tab" && offerTabSuggestion) {
      e.preventDefault();
      onDraftChange(suggestion);
      return;
    }
    if (e.key === "Escape" && running) {
      e.preventDefault();
      onStop();
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (canSend) onSend();
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (canSend) onSend();
      }}
      className="shrink-0 p-3 border-t border-zinc-800 bg-zinc-900/90 space-y-2"
    >
      <AgentComposerTray
        queue={queue}
        queuePaused={queuePaused}
        onEdit={onEditQueued}
        onRemove={onRemoveQueued}
        onResume={onResumeQueue}
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        aria-label="Attach images to chat"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length > 0) onAddFiles?.(files);
          e.target.value = "";
        }}
      />

      {showOptions && (
        <div className="p-2.5 rounded-xl bg-zinc-950/90 border border-zinc-800 space-y-2 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-zinc-400">Edit Scope</span>
            <div className="flex items-center gap-1">
              {[
                { id: "active", label: "Active" },
                { id: "all", label: "All" },
                { id: "range", label: "Range" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onScopeChange?.(opt.id)}
                  className={`px-2 py-0.5 rounded text-[10px] cursor-pointer ${
                    scope === opt.id
                      ? "bg-orange-600 text-white font-medium"
                      : "bg-zinc-900 text-zinc-400 hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {scope === "range" && (
            <div className="flex items-center gap-2">
              <span className="text-zinc-400 shrink-0">Slides:</span>
              <Input
                value={scopeRange}
                onChange={(e) => onScopeRangeChange?.(e.target.value)}
                placeholder="e.g. 2-5"
                className="h-6 text-[11px] bg-zinc-900 border-zinc-800 text-white"
              />
            </div>
          )}

          <div>
            <label className="text-zinc-400 block mb-1">Custom Instructions</label>
            <Input
              value={customInstructions}
              onChange={(e) => onCustomInstructionsChange?.(e.target.value)}
              placeholder="e.g. Keep bullets under 10 words, executive tone"
              className="h-7 text-[11px] bg-zinc-900 border-zinc-800 text-white"
            />
          </div>
        </div>
      )}

      {(pendingAttachments.length > 0 || isProcessingImages || (selectionPreview && includeSelection)) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {selectionPreview && includeSelection && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 border border-zinc-700 px-2 py-1 text-[11px] text-zinc-200 max-w-full">
              <Quote className="w-3 h-3 text-orange-400 shrink-0" />
              <span className="truncate max-w-[200px]">{selectionPreview}</span>
              <button
                type="button"
                aria-label="Detach selection"
                onClick={() => onIncludeSelectionChange?.(false)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}

          {pendingAttachments.map((att) => (
            <div
              key={att.id}
              className="relative flex items-center gap-1.5 bg-zinc-950 border border-zinc-700 rounded-lg p-1 pr-6 max-w-[160px]"
            >
              <img
                src={att.thumbDataUrl || att.dataUrl}
                alt={att.name}
                className="w-7 h-7 rounded object-cover shrink-0"
              />
              <span className="text-[10px] text-zinc-200 truncate">{att.name}</span>
              <button
                type="button"
                aria-label={`Remove ${att.name}`}
                onClick={() => onRemoveAttachment?.(att.id)}
                className="absolute right-1 top-1 p-0.5 rounded-full bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </div>
          ))}

          {isProcessingImages && (
            <span className="inline-flex items-center gap-1 text-[10px] text-orange-300 px-1.5">
              <Loader2 className="w-3 h-3 animate-spin" /> Processing image...
            </span>
          )}
        </div>
      )}

      <div className="rounded-xl border border-zinc-700 bg-zinc-950 focus-within:border-orange-500/70 transition-colors overflow-hidden">
        <div className="relative px-3 pt-2.5 pb-1">
          <textarea
            ref={composerRef}
            value={draft}
            disabled={!available}
            maxLength={LOCAL_AGENT_PROMPT_MAX}
            rows={2}
            onChange={(e) => onDraftChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={(e) => {
              const images = extractImagesFromClipboard(e.clipboardData);
              if (images.length > 0) {
                e.preventDefault();
                onAddFiles?.(images);
              }
            }}
            placeholder={
              !available
                ? "Install or sign in to a local assistant above to start..."
                : running
                  ? "Queue a follow-up instruction..."
                  : offerTabSuggestion
                    ? ""
                    : "Ask your local agent to inspect or edit slides, or drop/paste an image..."
            }
            className="w-full resize-none bg-transparent text-xs leading-5 text-white placeholder:text-zinc-500 outline-none max-h-36 min-h-[42px] disabled:cursor-not-allowed"
          />

          {offerTabSuggestion && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-3 top-2.5 flex items-center gap-1.5 text-xs text-zinc-500"
            >
              <span className="truncate">Follow up, or try &ldquo;{suggestion}&rdquo;</span>
              <kbd className="rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5 text-[9px] text-zinc-400 shrink-0">
                Tab
              </kbd>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 px-2 pb-2 pt-0.5">
          <button
            type="button"
            aria-label="Attach image"
            title={`Attach image (${pendingAttachments.length}/${MAX_CHAT_IMAGES})`}
            disabled={!available || isProcessingImages || pendingAttachments.length >= MAX_CHAT_IMAGES}
            onClick={() => fileInputRef.current?.click()}
            className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-zinc-400 hover:text-orange-400 hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
          >
            <ImagePlus className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            aria-label="Prompt scope and instructions"
            title="Target scope & custom instructions"
            onClick={() => setShowOptions((v) => !v)}
            className={`h-7 px-2 rounded-lg inline-flex items-center gap-1 text-[10px] transition-colors cursor-pointer ${
              showOptions || scope !== "all" || customInstructions
                ? "bg-zinc-800 text-orange-300"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800"
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>{scope === "active" ? "Active" : scope === "range" ? scopeRange : "All"}</span>
          </button>

          {selectionPreview && !includeSelection && (
            <button
              type="button"
              onClick={() => onIncludeSelectionChange?.(true)}
              className="h-6 px-2 rounded-full bg-zinc-900 border border-zinc-800 text-[10px] text-zinc-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <Quote className="w-2.5 h-2.5 text-orange-400" />
              Selection
            </button>
          )}

          <div className="ml-auto flex items-center gap-1.5">
            {running && !draft.trim() ? (
              <button
                type="button"
                aria-label="Stop generation"
                title="Stop (Esc)"
                onClick={onStop}
                className="relative h-7 w-7 rounded-full inline-flex items-center justify-center bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                aria-label={running ? "Add to queue" : "Send message"}
                title={running ? "Add to queue (Enter)" : "Send (Enter)"}
                disabled={!canSend}
                className={`h-7 w-7 rounded-full inline-flex items-center justify-center transition-colors ${
                  canSend
                    ? "bg-orange-600 hover:bg-orange-500 text-white cursor-pointer"
                    : "bg-zinc-800 text-zinc-500 cursor-not-allowed"
                }`}
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {running && activeTurn && (
          <div className="flex items-center justify-between px-3 py-1.5 border-t border-zinc-800/80 bg-zinc-900/60 text-[11px] text-zinc-300">
            <span className="inline-flex items-center gap-1.5 truncate">
              <Loader2 className="w-3 h-3 text-orange-400 animate-spin shrink-0" />
              <span className="truncate">{thinkingText}…</span>
            </span>
            <span className="font-mono text-[10px] text-zinc-400 shrink-0">{elapsed}</span>
          </div>
        )}
      </div>

      {available && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] text-zinc-500">Enter send • Ctrl+V drop images</span>
          <AgentPicker
            agent={agent}
            model={model}
            effort={effort}
            agents={agents}
            running={running}
            onPick={onPickAgent}
            onEffortChange={onEffortChange}
          />
        </div>
      )}
    </form>
  );
}
