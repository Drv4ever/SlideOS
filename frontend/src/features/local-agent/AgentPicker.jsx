import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/popover";
import { LOCAL_AGENT_DEFAULT_MODEL, LOCAL_AGENT_NAMES } from "./contracts";
import { usableAgents, usableModels, useEnabledAgents } from "./enabledAgents";
import { AgentMark } from "./AgentMark";
import {
  AgentPickerMenu,
  pickedEffort,
  pickedModel,
  shortEffortLabel,
} from "./AgentPickerMenu";

/**
 * Compact inline Agent / Model / Effort picker attached to the Copilot composer.
 */
export function AgentPicker({
  agent,
  model,
  effort,
  agents = [],
  running = false,
  onPick,
  onEffortChange,
}) {
  const [open, setOpen] = useState(false);
  const off = useEnabledAgents((s) => s.off);
  const modelsOff = useEnabledAgents((s) => s.modelsOff);

  const enabled = usableAgents(agents, off);
  const info = enabled.find((a) => a.id === agent) || enabled[0];
  if (!info) return null;

  const models = usableModels(info, modelsOff);
  const current = pickedModel({ ...info, models }, model);
  const currentEffort = current ? pickedEffort(current, effort) : undefined;

  const modelLabel =
    current && current.id !== LOCAL_AGENT_DEFAULT_MODEL
      ? current.label
      : current?.description?.includes(":")
        ? current.description.split(":").slice(1).join(":").trim()
        : "Auto";

  const effortTag =
    currentEffort && currentEffort.id !== LOCAL_AGENT_DEFAULT_MODEL
      ? shortEffortLabel(currentEffort.label)
      : null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Choose AI assistant and model"
          className="inline-flex items-center gap-1.5 max-w-full rounded-lg px-2 py-1 text-[11px] bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 transition-colors cursor-pointer"
        >
          <AgentMark agent={info.id} />
          <span className="font-medium truncate">{LOCAL_AGENT_NAMES[info.id]}</span>
          <span className="text-zinc-500">·</span>
          <span className="text-zinc-400 truncate max-w-[120px]">{modelLabel}</span>
          {effortTag && (
            <>
              <span className="text-zinc-500">·</span>
              <span className="text-orange-300 text-[10px]">{effortTag}</span>
            </>
          )}
          <ChevronDown className="w-3 h-3 text-zinc-500 shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        side="top"
        sideOffset={6}
        className="w-auto p-0 bg-transparent border-0 shadow-none z-50"
      >
        <AgentPickerMenu
          agent={agent}
          model={model}
          effort={effort}
          agents={agents}
          running={running}
          onPick={onPick}
          onEffortChange={onEffortChange}
          onClose={() => setOpen(false)}
        />
      </PopoverContent>
    </Popover>
  );
}
