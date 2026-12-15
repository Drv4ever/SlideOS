import React, { useState, useEffect, useCallback } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "../ui/dialog";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import {
  PROVIDER_META,
  PC_CLI_PROVIDERS,
  discoverProviders,
  getBridgeConfig,
  getCustomModelConfig,
  isLocalApiBase,
  saveBridgeConfig,
  saveCustomModelConfig,
  testProviderConnection,
} from "../../services/providerService";
import {
  Cpu,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Copy,
  CheckCircle2,
  AlertCircle,
  Loader2,
  PlugZap,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

const LOCAL_CARDS = ["antigravity-cli", "codex-cli", "claude-cli", "opencode-cli", "ollama"];
const CLOUD_CARDS = ["groq", "gemini", "openai", "anthropic", "custom"];

export default function CustomModelDialog({ open, onOpenChange, onSaved }) {
  const [provider, setProvider] = useState("groq");
  const [model, setModel] = useState("openai/gpt-oss-120b");
  const [baseUrl, setBaseUrl] = useState("https://api.groq.com/openai/v1");
  const [apiKey, setApiKey] = useState("");
  const [discovering, setDiscovering] = useState(false);
  const [discovery, setDiscovery] = useState(null);
  const [bridgeUrl, setBridgeUrl] = useState("http://127.0.0.1:11435");
  const [bridgeToken, setBridgeToken] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const loadDiscovery = useCallback(async (force = false) => {
    setDiscovering(true);
    try {
      const data = await discoverProviders({ force });
      setDiscovery(data);
    } finally {
      setDiscovering(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setTestResult(null);
    const saved = getCustomModelConfig();
    const bridge = getBridgeConfig();
    setBridgeUrl(bridge.url);
    setBridgeToken(bridge.token);

    if (saved) {
      const p = saved.provider || "custom";
      setProvider(p);
      setModel(saved.model || PROVIDER_META[p]?.defaultModel || "");
      setBaseUrl(saved.baseUrl || PROVIDER_META[p]?.baseUrl || "");
      setApiKey(saved.apiKey || "");
    } else {
      setProvider("groq");
      setModel("openai/gpt-oss-120b");
      setBaseUrl("https://api.groq.com/openai/v1");
      setApiKey("");
    }
    loadDiscovery(false);
  }, [open, loadDiscovery]);

  const selectProviderPreset = (preset) => {
    setProvider(preset);
    setTestResult(null);
    const meta = PROVIDER_META[preset] || PROVIDER_META.custom;
    const discovered = discovery?.providers?.find((p) => p.id === preset);
    const discoveredModel = discovered?.models?.[0] || meta.defaultModel || "";

    setModel(discoveredModel);
    setBaseUrl(meta.baseUrl || "");
    if (preset === "ollama") {
      setApiKey("ollama");
    } else if (PC_CLI_PROVIDERS.has(preset) || preset === "groq") {
      setApiKey("");
    } else {
      setApiKey("");
    }
  };

  const buildConfigPayload = () => {
    const trimmedModel = model.trim();
    const defaultGroqModel = PROVIDER_META.groq.defaultModel;
    if (
      provider === "groq" &&
      !apiKey.trim() &&
      (!trimmedModel || trimmedModel === defaultGroqModel)
    ) {
      return null;
    }
    return {
      provider,
      model: trimmedModel || PROVIDER_META[provider]?.defaultModel || "",
      baseUrl: baseUrl.trim(),
      apiKey: apiKey.trim(),
    };
  };

  const handleSaveBridge = async () => {
    saveBridgeConfig({ url: bridgeUrl, token: bridgeToken });
    toast.success("Bridge settings saved — scanning local PC providers...");
    await loadDiscovery(true);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      if (isLocalCliSelected() && !isLocalApiBase()) {
        saveBridgeConfig({ url: bridgeUrl, token: bridgeToken });
      }
      const res = await testProviderConnection(buildConfigPayload());
      setTestResult({ ok: true, ...res });
      toast.success(`Connected (${res.latencyMs}ms)`);
    } catch (err) {
      setTestResult({ ok: false, error: err.message });
      toast.error(err.message || "Connection test failed");
    } finally {
      setTesting(false);
    }
  };

  const isLocalCliSelected = () => PC_CLI_PROVIDERS.has(provider) || provider === "ollama";

  const handleSave = () => {
    if (isLocalCliSelected() && !isLocalApiBase()) {
      saveBridgeConfig({ url: bridgeUrl, token: bridgeToken });
    }
    const payload = buildConfigPayload();
    saveCustomModelConfig(payload);
    if (!payload) {
      toast.success("Using default zero-cost Groq engine");
    } else if (!isLocalApiBase() && isLocalCliSelected() && !discovery?.bridge?.online) {
      toast.warning(
        `Switched to ${PROVIDER_META[provider]?.shortLabel || provider} — start "node bridge/server.js" on your PC & click Connect before running.`
      );
    } else {
      toast.success(`Switched AI engine to ${PROVIDER_META[provider]?.shortLabel || provider}`);
    }
    onSaved?.(payload);
    onOpenChange(false);
  };

  const handleReset = () => {
    selectProviderPreset("groq");
    saveCustomModelConfig(null);
    toast.success("Reset to free default Groq engine");
    onSaved?.(null);
    onOpenChange(false);
  };

  const copyCommand = async (cmd) => {
    try {
      await navigator.clipboard.writeText(cmd);
      toast.success(`Copied: ${cmd}`);
    } catch {
      toast.info(`Run in terminal: ${cmd}`);
    }
  };

  const discoveredMap = new Map((discovery?.providers || []).map((p) => [p.id, p]));
  const selectedDiscovered = discoveredMap.get(provider);
  const availableModels =
    selectedDiscovered?.models?.length > 0
      ? selectedDiscovered.models
      : PROVIDER_META[provider]?.models || [];

  const renderStatusBadge = (id) => {
    const info = discoveredMap.get(id);
    if (!info) {
      return (
        <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-zinc-700 text-zinc-400">
          {PROVIDER_META[id]?.badge}
        </Badge>
      );
    }
    if (info.requiresBridge && !discovery?.bridge?.online) {
      return (
        <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-sky-500/40 text-sky-400">
          Bridge Needed
        </Badge>
      );
    }
    if (info.installed && info.authenticated === true) {
      return (
        <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-emerald-500/40 text-emerald-400">
          Ready
        </Badge>
      );
    }
    if (info.installed && info.authenticated === false) {
      return (
        <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-amber-500/40 text-amber-400">
          Sign In
        </Badge>
      );
    }
    if (info.installed) {
      return (
        <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-emerald-500/30 text-emerald-300">
          Detected
        </Badge>
      );
    }
    return (
      <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-zinc-700 text-zinc-500">
        Not Found
      </Badge>
    );
  };

  const needsBridgeSetup =
    !isLocalApiBase() &&
    (isLocalCliSelected() ||
      Boolean(discovery?.bridge?.online) ||
      Boolean(discovery?.bridge?.authError));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl bg-zinc-950 text-zinc-100 border-zinc-800 p-0 shadow-2xl max-h-[88vh] flex flex-col overflow-hidden gap-0">
        <DialogHeader className="gap-1.5 px-6 pt-5 pb-3 border-b border-zinc-800 shrink-0">
          <div className="flex items-center justify-between pr-6">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-orange-400">
                <Cpu className="w-4 h-4" />
              </div>
              <div>
                <DialogTitle className="text-sm font-semibold text-white">
                  AI Engine Hub & PC Accounts
                </DialogTitle>
                <DialogDescription className="text-xs text-zinc-400">
                  Powers Deck Generation, Remix, and Copilot Chat
                </DialogDescription>
              </div>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={discovering}
              onClick={() => loadDiscovery(true)}
              className="text-xs text-zinc-400 hover:text-white h-7 px-2 gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${discovering ? "animate-spin" : ""}`} />
              Scan PC
            </Button>
          </div>
        </DialogHeader>

        <div className="space-y-4 px-6 py-4 flex-1 min-h-0 overflow-y-auto">
          {/* Section 1: PC-Authenticated CLIs & Local Models */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                PC Signed-In CLIs & Local Models ($0 API Key)
              </span>
              {discovery?.bridge?.online && (
                <span className="text-[10px] text-emerald-400 flex items-center gap-1">
                  <PlugZap className="w-3 h-3" /> Bridge Online
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {LOCAL_CARDS.map((id) => {
                const meta = PROVIDER_META[id];
                const active = provider === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => selectProviderPreset(id)}
                    className={`p-2.5 rounded-xl text-left border text-xs transition-all flex flex-col gap-1 cursor-pointer ${
                      active
                        ? "bg-orange-500/10 border-orange-500 text-orange-300 font-medium"
                        : "bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700 hover:text-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate font-medium">{meta.label}</span>
                      {renderStatusBadge(id)}
                    </div>
                    <span className="text-[10px] text-zinc-400 truncate">
                      {id === "ollama"
                        ? `${discoveredMap.get("ollama")?.models?.length || 0} local model(s)`
                        : `Uses your signed-in \`${meta.loginCommand}\``}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 2: Cloud Free & BYOK */}
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 block mb-2">
              Cloud Free & Bring Your Own Key
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {CLOUD_CARDS.map((id) => {
                const meta = PROVIDER_META[id];
                const active = provider === id;
                const info = discoveredMap.get(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => selectProviderPreset(id)}
                    className={`p-2 rounded-xl text-left border text-xs transition-all flex flex-col gap-1 cursor-pointer ${
                      active
                        ? "bg-orange-500/10 border-orange-500 text-orange-300 font-medium"
                        : "bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700 hover:text-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate">{meta.shortLabel}</span>
                      <Badge variant="outline" className="text-[9px] px-1 py-0 border-zinc-700 text-zinc-400">
                        {info?.hasServerKey ? "Ready" : meta.badge}
                      </Badge>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* CLI Sign-In / Install Helper */}
          {PC_CLI_PROVIDERS.has(provider) && (
            <div className="p-3 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-zinc-200 font-medium">
                  <Terminal className="w-3.5 h-3.5 text-orange-400" />
                  <span>
                    {selectedDiscovered?.installed
                      ? selectedDiscovered?.authenticated === false
                        ? "CLI installed — sign in once in your terminal:"
                        : "Detected on PC — uses your active CLI session"
                      : "Install & sign in via official CLI:"}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => copyCommand(PROVIDER_META[provider].loginCommand)}
                  className="h-6 px-2 text-[11px] text-orange-300 hover:text-orange-200 gap-1"
                >
                  <Copy className="w-3 h-3" />
                  {PROVIDER_META[provider].loginCommand}
                </Button>
              </div>
              {selectedDiscovered?.authHint && (
                <p className="text-[11px] text-zinc-400">{selectedDiscovered.authHint}</p>
              )}
            </div>
          )}

          {/* Local Bridge Drawer for Hosted Frontend -> Local PC */}
          {needsBridgeSetup && (
            <div className="p-3 rounded-xl bg-sky-950/20 border border-sky-500/30 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-sky-300 flex items-center gap-1.5">
                  <PlugZap className="w-3.5 h-3.5" />
                  Hosted SlideOS ↔ Local Bridge (`slideos-bridge`)
                </span>
                <Badge
                  variant="outline"
                  className={
                    discovery?.bridge?.authError
                      ? "border-amber-500/40 text-amber-300 text-[10px]"
                      : discovery?.bridge?.online
                        ? "border-emerald-500/40 text-emerald-400 text-[10px]"
                        : "border-amber-500/40 text-amber-400 text-[10px]"
                  }
                >
                  {discovery?.bridge?.authError
                    ? "Token Required"
                    : discovery?.bridge?.online
                      ? "Connected"
                      : "Offline"}
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                <span>
                  Because this site talks to a remote backend, run <code className="px-1 py-0.5 rounded bg-zinc-900 text-sky-300">node bridge/server.js</code> on your PC and paste the printed pairing token below.
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => copyCommand("node bridge/server.js")}
                  className="h-6 px-2 text-[10px] text-sky-300 hover:text-sky-200 gap-1 shrink-0"
                >
                  <Copy className="w-3 h-3" />
                  Copy
                </Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Input
                  value={bridgeUrl}
                  onChange={(e) => setBridgeUrl(e.target.value)}
                  placeholder="http://127.0.0.1:11435"
                  className="text-xs bg-zinc-900 border-zinc-800 text-white h-8"
                />
                <div className="flex gap-1.5">
                  <Input
                    type="password"
                    value={bridgeToken}
                    onChange={(e) => setBridgeToken(e.target.value)}
                    placeholder="Bridge Pairing Token"
                    className="text-xs bg-zinc-900 border-zinc-800 text-white h-8"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={handleSaveBridge}
                    className="h-8 text-[11px] shrink-0"
                  >
                    Connect
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Model Selection */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-300 block">
              Model Identifier
            </label>
            {availableModels.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pb-1 max-h-24 overflow-y-auto pr-1">
                {availableModels.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setModel(m)}
                    className={`px-2 py-0.5 rounded-full text-[11px] border transition-colors cursor-pointer ${
                      model === m
                        ? "bg-orange-500/20 border-orange-500 text-orange-300"
                        : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}
            <Input
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="Model name (e.g. default, gpt-5.4, gemini-2.5-flash, llama3:latest)"
              className="text-xs bg-zinc-900 border-zinc-800 text-white"
            />
          </div>

          {/* HTTP Endpoint & Key (hidden for local CLI mode) */}
          {!PC_CLI_PROVIDERS.has(provider) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-zinc-300 block mb-1">
                  Base URL
                </label>
                <Input
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://api.groq.com/openai/v1"
                  className="text-xs bg-zinc-900 border-zinc-800 text-white"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-zinc-300">
                    API Key {provider === "groq" || provider === "ollama" ? "(Optional)" : ""}
                  </label>
                  <span className="text-[10px] text-zinc-500">Browser local only</span>
                </div>
                <Input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={
                    provider === "groq"
                      ? "Blank = server free key"
                      : provider === "ollama"
                        ? "ollama"
                        : "Paste API key"
                  }
                  className="text-xs bg-zinc-900 border-zinc-800 text-white"
                />
              </div>
            </div>
          )}

          {/* Test Result Banner */}
          {testResult && (
            <div
              className={`p-2.5 rounded-lg border flex items-start gap-2 text-xs ${
                testResult.ok
                  ? "bg-emerald-950/30 border-emerald-500/40 text-emerald-300"
                  : "bg-rose-950/30 border-rose-500/40 text-rose-300"
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span className="break-all">
                {testResult.ok
                  ? `Verified ${testResult.model} in ${testResult.latencyMs}ms.`
                  : testResult.error}
              </span>
            </div>
          )}

          <div className="p-2.5 rounded-lg bg-zinc-900/50 border border-zinc-800/80 flex items-start gap-2 text-[11px] text-zinc-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              PC CLI providers execute through the official `agy`, `codex`, `claude`, or `opencode` binary on your machine without copying or storing account passwords.
            </span>
          </div>
        </div>

        <DialogFooter className="gap-2 px-6 py-3.5 border-t border-zinc-800 flex-wrap sm:justify-between shrink-0 bg-zinc-950">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleReset}
              className="text-xs text-zinc-400 hover:text-white"
            >
              Reset Default
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={testing}
              onClick={handleTest}
              className="text-xs border-zinc-700 text-zinc-200 hover:bg-zinc-800 gap-1.5"
            >
              {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-orange-400" />}
              Test Connection
            </Button>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={handleSave}
            className="text-xs bg-orange-600 hover:bg-orange-500 text-white"
          >
            Save & Activate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
