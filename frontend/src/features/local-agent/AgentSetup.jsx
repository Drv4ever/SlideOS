import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Copy, ExternalLink, Loader2, PlugZap, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Switch } from "../../components/ui/switch";
import { getBridgeConfig, saveBridgeConfig } from "../../services/providerService";
import { LOCAL_AGENT_BLURBS, LOCAL_AGENT_IDS, LOCAL_AGENT_NAMES } from "./contracts";
import { isAgentEnabled, useEnabledAgents } from "./enabledAgents";
import { listLocalAgents, setupLocalAgent } from "./localAgentClient";
import { AgentMark } from "./AgentMark";

export function nextSetupStep(agent) {
  if (!agent) return "unknown";
  if (!agent.available) return "install";
  if (agent.signedIn === false) return "sign-in";
  return "ready";
}

export function statusLine(step, work, loading, signedIn) {
  if (work?.phase === "installing") {
    return work.note ? `Installing… ${work.note}` : "Installing…";
  }
  if (work?.phase === "signing-in") {
    return "Finish signing in in your browser…";
  }
  if (loading) return "Scanning your PC…";
  if (step === "install") return "Not on this computer yet";
  if (step === "sign-in") return "Installed. Needs you to sign in";
  if (step === "unknown") return "Not scanned — host offline or unavailable";
  return signedIn ? "Installed and signed in" : "Installed and ready";
}

export function useAgentSetup(sharedDiscovery = null) {
  const hasShared = Boolean(sharedDiscovery && "agents" in sharedDiscovery);
  const [localAgents, setLocalAgents] = useState(undefined);
  const [localLoading, setLocalLoading] = useState(!hasShared);
  const [meta, setMeta] = useState({
    enabled: true,
    viaBridge: false,
    needsBridge: false,
    backendOffline: false,
    error: null,
    bridge: null,
  });
  const [work, setWork] = useState({});
  const [errors, setErrors] = useState({});
  const off = useEnabledAgents((s) => s.off);
  const setEnabled = useEnabledAgents((s) => s.setEnabled);
  const controllersRef = useRef(new Map());

  const refresh = useCallback(
    async (force = false) => {
      if (hasShared && sharedDiscovery.onRefresh) {
        return sharedDiscovery.onRefresh(force);
      }
      setLocalLoading(true);
      try {
        const result = await listLocalAgents(undefined, { force });
        setLocalAgents(result.agents || []);
        setMeta({
          enabled: Boolean(result.enabled),
          viaBridge: Boolean(result.viaBridge),
          needsBridge: Boolean(result.needsBridge),
          backendOffline: Boolean(result.backendOffline),
          error: result.error || null,
          bridge: result.bridge || null,
        });
      } catch (err) {
        setLocalAgents([]);
        setMeta((prev) => ({
          ...prev,
          enabled: false,
          error: err instanceof Error ? err.message : "Failed to scan local assistants.",
        }));
      } finally {
        setLocalLoading(false);
      }
    },
    [hasShared, sharedDiscovery]
  );

  useEffect(() => {
    if (!hasShared) {
      void refresh(false);
    }
    const ctrls = controllersRef.current;
    return () => {
      for (const c of ctrls.values()) c.abort();
      ctrls.clear();
    };
  }, [hasShared, refresh]);

  const agents = hasShared ? sharedDiscovery.agents : localAgents;
  const loading = hasShared ? Boolean(sharedDiscovery.loading) : localLoading;
  const resolvedMeta = hasShared ? sharedDiscovery.meta || meta : meta;

  const patchWork = (id, next) =>
    setWork((prev) => ({ ...prev, [id]: next }));

  const runAction = async (id, action) => {
    const controller = new AbortController();
    controllersRef.current.set(id, controller);
    patchWork(id, { phase: action === "install" ? "installing" : "signing-in" });

    let failure;
    try {
      await setupLocalAgent(
        { agent: id, action },
        (ev) => {
          if (ev.type === "link") {
            setWork((prev) => ({
              ...prev,
              [id]: { ...(prev[id] || {}), phase: "signing-in", link: ev.url },
            }));
          } else if (ev.type === "log") {
            setWork((prev) =>
              prev[id] ? { ...prev, [id]: { ...prev[id], note: ev.text } } : prev
            );
          } else if (ev.type === "done") {
            failure = ev.ok ? undefined : ev.error;
          }
        },
        controller.signal
      );
    } catch (err) {
      failure = controller.signal.aborted
        ? "Cancelled."
        : err instanceof Error
          ? err.message
          : "Setup did not finish.";
    }

    controllersRef.current.delete(id);
    setErrors((prev) => ({ ...prev, [id]: failure }));
    return failure === undefined;
  };

  const start = async (id, step) => {
    setErrors((prev) => ({ ...prev, [id]: undefined }));
    let ok = true;
    if (step === "install") {
      ok = await runAction(id, "install");
      if (ok && id !== "opencode") {
        ok = await runAction(id, "login");
      }
    } else {
      ok = await runAction(id, "login");
    }
    patchWork(id, undefined);
    await refresh(true);
    return ok;
  };

  const cancel = (id) => {
    controllersRef.current.get(id)?.abort();
  };

  return { agents, loading, meta: resolvedMeta, work, errors, off, setEnabled, start, cancel, refresh };
}

export function BridgeConnectionCard({ bridge, onConnected }) {
  const initial = getBridgeConfig();
  const [url, setUrl] = useState(initial.url);
  const [token, setToken] = useState(initial.token);

  return (
    <div className="rounded-xl border border-sky-500/30 bg-sky-950/20 p-3 space-y-2 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-sky-300 inline-flex items-center gap-1.5">
          <PlugZap className="w-3.5 h-3.5" />
          Connect Local PC Bridge
        </span>
        <span className="text-[10px] text-zinc-400">
          {bridge?.authError ? "Token required" : bridge?.online ? "Connected" : "Offline"}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
        <span>
          Run <code className="px-1 py-0.5 rounded bg-zinc-900 text-sky-300">node bridge/server.js</code> on your PC and paste the pairing token:
        </span>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText("node bridge/server.js").then(
              () => toast.success("Copied: node bridge/server.js"),
              () => {}
            );
          }}
          className="text-sky-300 hover:text-sky-200 inline-flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <Copy className="w-3 h-3" /> Copy
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        <Input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="http://127.0.0.1:11435"
          className="h-7 text-xs bg-zinc-900 border-zinc-800 text-white"
        />
        <div className="flex gap-1.5">
          <Input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Pairing token"
            className="h-7 text-xs bg-zinc-900 border-zinc-800 text-white"
          />
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              saveBridgeConfig({ url, token });
              toast.success("Bridge saved — scanning local assistants...");
              void onConnected?.(true);
            }}
            className="h-7 text-[11px] shrink-0"
          >
            Connect
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Self-service local agent install & sign-in list matching Underleaf's `agent-setup.tsx`.
 */
export function AgentSetupList({ discovery = null, onReadyChange }) {
  const hasShared = Boolean(discovery && "agents" in discovery);
  const { agents, loading, meta, work, errors, off, setEnabled, start, cancel, refresh } =
    useAgentSetup(discovery);
  const onReadyRef = useRef(onReadyChange);
  const prevReadyRef = useRef(false);
  onReadyRef.current = onReadyChange;

  useEffect(() => {
    if (hasShared) return;
    const ready = (agents ?? []).some(
      (a) => nextSetupStep(a) === "ready" && isAgentEnabled(off, a.id)
    );
    if (ready !== prevReadyRef.current) {
      prevReadyRef.current = ready;
      onReadyRef.current?.(ready);
    }
  }, [hasShared, agents, off]);

  const showOfflineBanner = !loading && agents !== undefined && !meta.enabled;

  return (
    <div className="space-y-2.5 w-full">
      {showOfflineBanner && (
        <div
          role="alert"
          className="rounded-xl border border-amber-500/35 bg-amber-950/25 p-3 text-xs space-y-2 text-left"
        >
          <div className="flex items-start gap-2 text-amber-200">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1 flex-1 min-w-0">
              <div className="font-medium">Could not scan local assistants</div>
              <p className="text-[11px] text-amber-200/80 leading-relaxed">
                {meta.error ||
                  "Make sure the SlideOS backend server or local bridge is running on your PC."}
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={loading}
            onClick={() => void refresh(true)}
            className="h-7 text-[11px] border-amber-500/40 bg-amber-950/40 text-amber-100 hover:bg-amber-900/50 gap-1.5"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
            Retry Scan
          </Button>
        </div>
      )}

      {(meta.needsBridge || meta.backendOffline || meta.bridge?.authError) && (
        <BridgeConnectionCard bridge={meta.bridge} onConnected={refresh} />
      )}

      <ul className="flex flex-col gap-1.5 text-left" aria-label="Local AI assistants">
        {LOCAL_AGENT_IDS.map((id) => {
          const info = agents?.find((c) => c.id === id);
          const step = nextSetupStep(info);
          const current = work[id];
          const error = errors[id];

          return (
            <li
              key={id}
              className="flex items-center gap-2.5 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-2"
            >
              <AgentMark agent={id} size="md" />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-white truncate">
                  {LOCAL_AGENT_NAMES[id]}{" "}
                  <span className="font-normal text-zinc-400">· {LOCAL_AGENT_BLURBS[id]}</span>
                </div>
                <div
                  aria-live="polite"
                  className={`mt-0.5 text-[11px] truncate ${
                    error ? "text-rose-400" : "text-zinc-400"
                  }`}
                >
                  {error ?? statusLine(step, current, loading || agents === undefined, info?.signedIn)}
                </div>
              </div>

              {current?.phase === "signing-in" && current.link && (
                <a
                  href={current.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-orange-300 underline underline-offset-2 shrink-0"
                >
                  Open page <ExternalLink className="w-3 h-3" />
                </a>
              )}

              {current ? (
                <button
                  type="button"
                  onClick={() => cancel(id)}
                  className="px-2.5 py-1 rounded-lg bg-zinc-800 text-[11px] text-zinc-300 hover:text-white shrink-0 cursor-pointer"
                >
                  Cancel
                </button>
              ) : step === "install" || step === "sign-in" ? (
                <button
                  type="button"
                  onClick={() => void start(id, step)}
                  className="px-3 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] font-medium text-white shrink-0 cursor-pointer"
                >
                  {error ? "Try again" : step === "install" ? "Install" : "Sign in"}
                </button>
              ) : loading || agents === undefined ? (
                <Loader2 className="w-4 h-4 animate-spin text-zinc-500 shrink-0" />
              ) : null}

              <Switch
                checked={isAgentEnabled(off, id)}
                onCheckedChange={(on) => setEnabled(id, on)}
                aria-label={`Use ${LOCAL_AGENT_NAMES[id]}`}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
