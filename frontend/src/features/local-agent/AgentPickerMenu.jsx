import React, { Fragment, useEffect, useMemo, useState } from "react";
import { Check } from "lucide-react";
import { LOCAL_AGENT_DEFAULT_MODEL, LOCAL_AGENT_NAMES } from "./contracts";
import { usableAgents, usableModels, useEnabledAgents } from "./enabledAgents";
import { AgentMark } from "./AgentMark";

const SHORT_EFFORT = Object.freeze({
  Default: "Auto",
  Minimal: "Min",
  Medium: "Med",
  "Extra high": "XHigh",
});

export function shortEffortLabel(label = "") {
  return SHORT_EFFORT[label] ?? label;
}

export function pickedModel(info, modelId) {
  if (!info?.models?.length) return undefined;
  return (
    info.models.find((m) => m.id === modelId) ||
    info.models.find((m) => m.id === LOCAL_AGENT_DEFAULT_MODEL) ||
    info.models[0]
  );
}

export function pickedEffort(model, effortId) {
  if (!model?.efforts?.length) return undefined;
  return (
    model.efforts.find((e) => e.id === effortId) ||
    model.efforts.find((e) => e.id === LOCAL_AGENT_DEFAULT_MODEL) ||
    model.efforts[0]
  );
}

function defaultSettingName(option) {
  const desc = option?.description || "";
  const idx = desc.indexOf(":");
  return idx >= 0 ? desc.slice(idx + 1).trim() : "";
}

function groupModels(models = []) {
  const groups = [];
  for (const model of models) {
    const header = model.group;
    const existing = groups.find((g) => g.header === header);
    if (existing) {
      existing.models.push(model);
    } else {
      groups.push({ header, models: [model] });
    }
  }
  return groups;
}

/**
 * Two-column agent/model/effort menu matching Underleaf's `agent-picker-menu.tsx`.
 */
export function AgentPickerMenu({
  agent,
  model,
  effort,
  agents = [],
  running = false,
  onPick,
  onEffortChange,
  onClose,
}) {
  const off = useEnabledAgents((s) => s.off);
  const modelsOff = useEnabledAgents((s) => s.modelsOff);
  const enabledAgents = useMemo(() => usableAgents(agents, off), [agents, off]);
  const [viewing, setViewing] = useState(agent);

  useEffect(() => {
    setViewing(agent);
  }, [agent]);

  const viewingInfo =
    enabledAgents.find((a) => a.id === viewing) ||
    enabledAgents.find((a) => a.id === agent) ||
    enabledAgents[0];

  const isOwn = viewingInfo?.id === agent;
  const models = useMemo(
    () => (viewingInfo ? usableModels(viewingInfo, modelsOff) : []),
    [viewingInfo, modelsOff]
  );
  const currentModel = isOwn ? pickedModel(viewingInfo, model) : undefined;
  const efforts = currentModel?.efforts || [];
  const selectedEffort = currentModel
    ? pickedEffort(currentModel, effort)?.id || LOCAL_AGENT_DEFAULT_MODEL
    : LOCAL_AGENT_DEFAULT_MODEL;

  const showSidebar = enabledAgents.length > 1;

  return (
    <div className="flex w-[340px] max-w-[92vw] max-h-[340px] overflow-hidden rounded-xl bg-zinc-950 text-zinc-100 border border-zinc-800 shadow-2xl">
      {showSidebar && (
        <div
          role="listbox"
          aria-label="Assistants"
          className="w-32 shrink-0 border-r border-zinc-800/90 bg-zinc-900/50 p-1.5 space-y-0.5 overflow-y-auto"
        >
          {enabledAgents.map((cand) => {
            const showing = viewingInfo?.id === cand.id;
            const inUse = cand.id === agent;
            const blocked = running && !inUse;
            return (
              <button
                key={cand.id}
                type="button"
                role="option"
                aria-selected={showing}
                disabled={blocked}
                onClick={() => setViewing(cand.id)}
                onMouseEnter={() => {
                  if (!blocked) setViewing(cand.id);
                }}
                className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${
                  showing
                    ? "bg-zinc-800 text-white font-medium"
                    : "text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200"
                } ${blocked ? "opacity-45 cursor-not-allowed" : "cursor-pointer"}`}
              >
                <AgentMark agent={cand.id} />
                <span className="min-w-0 flex-1 truncate">{LOCAL_AGENT_NAMES[cand.id]}</span>
                {inUse && (
                  <span
                    aria-label="In use"
                    className="w-1.5 h-1.5 rounded-full bg-orange-500 shrink-0"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {viewingInfo && (
          <div className="px-3 pt-2.5 pb-1 text-[10px] font-medium uppercase tracking-wider text-zinc-500">
            {isOwn
              ? `${LOCAL_AGENT_NAMES[viewingInfo.id]} models`
              : `Switch to ${LOCAL_AGENT_NAMES[viewingInfo.id]}`}
          </div>
        )}

        <div
          role="listbox"
          aria-label={viewingInfo ? `${LOCAL_AGENT_NAMES[viewingInfo.id]} models` : "Models"}
          className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-1.5 space-y-0.5"
        >
          {viewingInfo &&
            groupModels(models).map((group) => (
              <Fragment key={group.header || "default-group"}>
                {group.header && (
                  <div className="px-2 pt-2 pb-0.5 text-[10px] font-medium text-zinc-500">
                    {group.header}
                  </div>
                )}
                {group.models.map((opt) => {
                  const selected =
                    isOwn && opt.id === (currentModel?.id ?? LOCAL_AGENT_DEFAULT_MODEL);
                  const blocked = running && !isOwn;
                  const setting = defaultSettingName(opt);
                  const title =
                    opt.id === LOCAL_AGENT_DEFAULT_MODEL
                      ? setting
                        ? `Default (${setting})`
                        : "Default"
                      : opt.label;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      disabled={blocked}
                      onClick={() => {
                        if (blocked) return;
                        onPick(viewingInfo.id, opt.id);
                        if (!isOwn || !opt.efforts?.length) {
                          onClose?.();
                        }
                      }}
                      className={`flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${
                        selected
                          ? "bg-orange-500/12 text-white"
                          : "text-zinc-300 hover:bg-zinc-900"
                      } ${blocked ? "opacity-45 cursor-not-allowed" : "cursor-pointer"}`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{title}</div>
                        {opt.description && (
                          <div className="text-[10px] text-zinc-400 line-clamp-2 leading-snug">
                            {opt.id === LOCAL_AGENT_DEFAULT_MODEL
                              ? `Whatever ${LOCAL_AGENT_NAMES[viewingInfo.id]} is set to`
                              : opt.description}
                          </div>
                        )}
                      </div>
                      {selected && <Check className="w-3.5 h-3.5 text-orange-400 shrink-0 mt-0.5" />}
                    </button>
                  );
                })}
              </Fragment>
            ))}
        </div>

        {isOwn && efforts.length > 0 && (
          <div className="border-t border-zinc-800 px-2.5 py-2 bg-zinc-900/40">
            <div className="text-[10px] text-zinc-500 mb-1.5 font-medium">Thinking Effort</div>
            <div className="flex items-center gap-1 flex-wrap">
              {efforts.map((choice) => {
                const active = choice.id === selectedEffort;
                return (
                  <button
                    key={choice.id}
                    type="button"
                    onClick={() => onEffortChange(choice.id)}
                    title={choice.description || choice.label}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition-colors cursor-pointer ${
                      active
                        ? "bg-orange-600 text-white"
                        : "bg-zinc-900 text-zinc-400 border border-zinc-800 hover:text-zinc-200"
                    }`}
                  >
                    {shortEffortLabel(choice.label)}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
