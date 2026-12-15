import React, { useState } from "react";
import { AlertCircle, ChevronRight, Cpu, ExternalLink, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { Button } from "../../components/ui/button";
import { Switch } from "../../components/ui/switch";
import { LOCAL_AGENT_BLURBS, LOCAL_AGENT_DEFAULT_MODEL, LOCAL_AGENT_IDS, LOCAL_AGENT_NAMES } from "./contracts";
import { isAgentEnabled, modelKey, useEnabledAgents } from "./enabledAgents";
import { AgentMark } from "./AgentMark";
import { BridgeConnectionCard, nextSetupStep, statusLine, useAgentSetup } from "./AgentSetup";

function ModelVisibilityList({ agentId, agentName, models }) {
  const [open, setOpen] = useState(false);
  const modelsOff = useEnabledAgents((s) => s.modelsOff);
  const setModelEnabled = useEnabledAgents((s) => s.setModelEnabled);

  const visibleCount = models.filter(
    (m) => !modelsOff.includes(modelKey(agentId, m.id))
  ).length;

  return (
    <div className="border-t border-zinc-800/80">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-1.5 py-2 text-left text-xs text-zinc-300 hover:text-white cursor-pointer"
      >
        <ChevronRight
          className={`w-3.5 h-3.5 text-zinc-500 transition-transform ${open ? "rotate-90" : ""}`}
        />
        <span className="flex-1">Models</span>
        <span className="text-[11px] text-zinc-500">
          {visibleCount === models.length
            ? `All ${models.length} in picker`
            : `${visibleCount} of ${models.length} in picker`}
        </span>
      </button>

      {open && (
        <ul aria-label={`${agentName} models`} className="max-h-52 overflow-y-auto pl-5 pb-2 space-y-1">
          {models.map((m) => (
            <li
              key={m.id}
              className="flex items-center justify-between gap-3 border-t border-zinc-800/60 py-1.5 text-xs"
            >
              <span className="truncate text-zinc-200">
                {m.label}
                {m.group && <span className="text-zinc-500"> · {m.group}</span>}
              </span>
              <Switch
                checked={!modelsOff.includes(modelKey(agentId, m.id))}
                onCheckedChange={(on) => setModelEnabled(agentId, m.id, on)}
                aria-label={`Show ${m.label} in picker`}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Local Agent Settings dialog matching Underleaf's `agent-settings.tsx`:
 * Install, Sign in, Enable/Disable, per-model visibility, and bridge pairing.
 */
export function AgentSettingsDialog({ open, onOpenChange, discovery = null, onAgentsChanged }) {
  const hasShared = Boolean(discovery && "agents" in discovery);
  const { agents, loading, meta, work, errors, off, setEnabled, start, cancel, refresh } =
    useAgentSetup(discovery);
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh(true);
      if (!hasShared) {
        onAgentsChanged?.();
      }
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl bg-zinc-950 text-zinc-100 border-zinc-800 p-0 shadow-2xl max-h-[86vh] flex flex-col overflow-hidden gap-0">
        <DialogHeader className="px-6 pt-5 pb-3 border-b border-zinc-800 shrink-0">
          <div className="flex items-center justify-between pr-6">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-orange-400">
                <Cpu className="w-4 h-4" />
              </div>
              <div>
                <DialogTitle className="text-sm font-semibold text-white">
                  Local AI Assistants
                </DialogTitle>
                <DialogDescription className="text-xs text-zinc-400">
                  Connect Claude, Codex, Antigravity, or OpenCode from your computer
                </DialogDescription>
              </div>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={refreshing}
              onClick={handleRefresh}
              className="text-xs text-zinc-400 hover:text-white h-7 px-2 gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              Scan PC
            </Button>
          </div>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 space-y-3">
          {!loading && agents !== undefined && !meta.enabled && (
            <div
              role="alert"
              className="rounded-xl border border-amber-500/35 bg-amber-950/25 p-3 text-xs flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-2 text-amber-200 min-w-0">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5 min-w-0">
                  <div className="font-medium">Could not scan local assistants</div>
                  <p className="text-[11px] text-amber-200/80 leading-relaxed">
                    {meta.error ||
                      "Make sure your SlideOS backend server or local bridge is running."}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={refreshing}
                onClick={handleRefresh}
                className="h-7 text-[11px] border-amber-500/40 bg-amber-950/40 text-amber-100 hover:bg-amber-900/50 shrink-0"
              >
                Retry
              </Button>
            </div>
          )}

          {(meta.needsBridge || meta.backendOffline || meta.viaBridge || meta.bridge?.online || meta.bridge?.authError) && (
            <BridgeConnectionCard bridge={meta.bridge} onConnected={handleRefresh} />
          )}

          {LOCAL_AGENT_IDS.map((id) => {
            const info = agents?.find((a) => a.id === id);
            const step = nextSetupStep(info);
            const currentWork = work[id];
            const error = errors[id];
            const enabled = isAgentEnabled(off, id);
            const models = (info?.models || []).filter(
              (m) => m.id !== LOCAL_AGENT_DEFAULT_MODEL
            );
            const status =
              error ??
              (enabled || step !== "ready"
                ? statusLine(step, currentWork, loading || agents === undefined, info?.signedIn)
                : "Off. Hidden from the Copilot picker.");

            return (
              <section
                key={id}
                aria-label={LOCAL_AGENT_NAMES[id]}
                className="rounded-xl border border-zinc-800 bg-zinc-900/60 px-3.5"
              >
                <div className="flex items-center gap-3 py-2.5">
                  <AgentMark agent={id} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-white">
                      {LOCAL_AGENT_NAMES[id]}{" "}
                      <span className="font-normal text-zinc-400">· {LOCAL_AGENT_BLURBS[id]}</span>
                    </div>
                    <div
                      aria-live="polite"
                      className={`mt-0.5 text-[11px] truncate ${
                        error ? "text-rose-400" : "text-zinc-400"
                      }`}
                    >
                      {status}
                    </div>
                  </div>

                  {currentWork?.phase === "signing-in" && currentWork.link && (
                    <a
                      href={currentWork.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] text-orange-300 underline inline-flex items-center gap-1 shrink-0"
                    >
                      Open sign-in <ExternalLink className="w-3 h-3" />
                    </a>
                  )}

                  {currentWork ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => cancel(id)}
                      className="h-7 text-xs border-zinc-700"
                    >
                      Cancel
                    </Button>
                  ) : step === "install" || step === "sign-in" ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        await start(id, step);
                        if (!hasShared) onAgentsChanged?.();
                      }}
                      className="h-7 text-xs border-zinc-700 text-zinc-200 hover:bg-zinc-800"
                    >
                      {error ? "Try Again" : step === "install" ? "Install" : "Sign In"}
                    </Button>
                  ) : step === "unknown" && agents === undefined ? (
                    <Loader2 className="w-4 h-4 animate-spin text-zinc-500 shrink-0" />
                  ) : null}

                  <Switch
                    checked={enabled}
                    onCheckedChange={(on) => setEnabled(id, on)}
                    aria-label={`Use ${LOCAL_AGENT_NAMES[id]}`}
                  />
                </div>

                {enabled && step !== "install" && models.length > 0 && (
                  <ModelVisibilityList
                    agentId={id}
                    agentName={LOCAL_AGENT_NAMES[id]}
                    models={models}
                  />
                )}
              </section>
            );
          })}

          <div className="p-2.5 rounded-xl bg-zinc-900/50 border border-zinc-800/80 flex items-start gap-2 text-[11px] text-zinc-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Local agents run via official CLI / ACP tools using your own login session and only receive access to SlideOS MCP deck tools — never arbitrary shell or disk writes.
            </span>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
