import React, { useState } from "react";
import { CheckCircle2, X, Check, Layers } from "lucide-react";
import { Button } from "../ui/button";

function describeAction(act) {
  const p = act?.params || {};
  const slideLabel =
    typeof p.slideIndex === "number"
      ? `Slide ${p.slideIndex + 1}`
      : typeof p.index === "number"
        ? `At #${p.index + 1}`
        : "Deck";

  switch (act?.type) {
    case "change_layout":
      return { title: `${slideLabel}: Switch layout → ${p.layout}`, detail: "" };
    case "update_slide":
      return {
        title: `${slideLabel}: Update content`,
        detail: p.heading ? `Heading: "${p.heading}"` : `${p.content?.length || 0} bullet(s)`,
      };
    case "insert_slide":
      return { title: `Insert "${p.heading || "New Slide"}" (${p.layout || "content-only"})`, detail: slideLabel };
    case "delete_slide":
      return { title: `Delete ${slideLabel}`, detail: "" };
    case "reorder_slide":
      return { title: `Move Slide ${(p.fromIndex ?? 0) + 1} → ${(p.toIndex ?? 0) + 1}`, detail: "" };
    case "generate_speaker_notes":
      return { title: `${slideLabel}: Add speaker notes`, detail: String(p.notes || "").slice(0, 70) };
    case "set_column_titles":
      return { title: `${slideLabel}: Column headers`, detail: `"${p.leftTitle}" | "${p.rightTitle}"` };
    case "update_theme":
      return { title: "Update presentation theme", detail: p.themeId || p.primary || "Custom palette/fonts" };
    case "regenerate_image":
      return { title: `${slideLabel}: Refresh ${p.mode === "ai" ? "AI" : "stock"} visual`, detail: p.imageKeyword };
    case "attach_image_to_slide":
      return { title: `${slideLabel}: Place attached image`, detail: p.alt || p.attachmentId || "User image" };
    case "batch_update_slides":
      return { title: `Batch update ${p.updates?.length || 0} slide(s)`, detail: "" };
    case "generate_all_speaker_notes":
      return { title: `Generate speaker notes for ${p.notesByIndex?.length || 0} slide(s)`, detail: "" };
    default:
      return { title: act?.type || "Edit", detail: "" };
  }
}

export default function CopilotActionPreview({
  actions = [],
  applied = false,
  discarded = false,
  onApply,
  onDiscard,
}) {
  const [selected, setSelected] = useState(() => actions.map((_, idx) => idx));

  if (!actions.length) return null;

  if (applied) {
    return (
      <div className="mt-2.5 pt-2 border-t border-zinc-800 flex items-center gap-1.5 text-[10px] text-emerald-400">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>Applied {actions.length} approved action(s)</span>
      </div>
    );
  }

  if (discarded) {
    return (
      <div className="mt-2.5 pt-2 border-t border-zinc-800 text-[10px] text-zinc-500 italic">
        Proposed edits discarded
      </div>
    );
  }

  const toggleIndex = (idx) => {
    setSelected((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleApplySelected = () => {
    const chosen = actions.filter((_, idx) => selected.includes(idx));
    if (chosen.length > 0) {
      onApply?.(chosen);
    }
  };

  return (
    <div className="mt-2.5 pt-2.5 border-t border-zinc-800 space-y-2">
      <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-amber-400 font-semibold">
        <span className="flex items-center gap-1">
          <Layers className="w-3 h-3" />
          Review Proposed Edits ({selected.length}/{actions.length})
        </span>
      </div>

      <div className="space-y-1.5">
        {actions.map((act, idx) => {
          const info = describeAction(act);
          const checked = selected.includes(idx);
          return (
            <label
              key={idx}
              className={`flex items-start gap-2 p-2 rounded-lg border text-[11px] cursor-pointer transition-colors ${
                checked
                  ? "bg-amber-500/10 border-amber-500/40 text-zinc-100"
                  : "bg-zinc-950/60 border-zinc-800 text-zinc-400"
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggleIndex(idx)}
                className="mt-0.5 accent-orange-500"
              />
              <div className="min-w-0 flex-1">
                <div className="font-medium truncate">{info.title}</div>
                {info.detail && (
                  <div className="text-[10px] text-zinc-400 truncate">{info.detail}</div>
                )}
              </div>
            </label>
          );
        })}
      </div>

      <div className="flex items-center justify-end gap-1.5 pt-1">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={onDiscard}
          className="h-6 px-2 text-[11px] text-zinc-400 hover:text-white gap-1"
        >
          <X className="w-3 h-3" />
          Discard
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={selected.length === 0}
          onClick={handleApplySelected}
          className="h-6 px-2.5 text-[11px] bg-emerald-600 hover:bg-emerald-500 text-white gap-1"
        >
          <Check className="w-3 h-3" />
          Apply ({selected.length})
        </Button>
      </div>
    </div>
  );
}
