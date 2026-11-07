import React, { useState, useEffect } from "react";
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
  getCustomModelConfig,
  saveCustomModelConfig,
} from "../../services/agentService";
import { Settings2, Cpu, Check, RotateCcw, ShieldCheck, Zap } from "lucide-react";
import { toast } from "sonner";

export default function CustomModelDialog({ open, onOpenChange }) {
  const [provider, setProvider] = useState("groq");
  const [model, setModel] = useState("openai/gpt-oss-120b");
  const [baseUrl, setBaseUrl] = useState("https://api.groq.com/openai/v1");
  const [apiKey, setApiKey] = useState("");

  useEffect(() => {
    if (open) {
      const saved = getCustomModelConfig();
      if (saved) {
        setProvider(saved.provider || "custom");
        setModel(saved.model || "");
        setBaseUrl(saved.baseUrl || "");
        setApiKey(saved.apiKey || "");
      } else {
        setProvider("groq");
        setModel("openai/gpt-oss-120b");
        setBaseUrl("https://api.groq.com/openai/v1");
        setApiKey("");
      }
    }
  }, [open]);

  const selectProviderPreset = (preset) => {
    setProvider(preset);
    if (preset === "groq") {
      setModel("openai/gpt-oss-120b");
      setBaseUrl("https://api.groq.com/openai/v1");
      setApiKey("");
    } else if (preset === "ollama") {
      setModel("llama3:latest");
      setBaseUrl("http://localhost:11434/v1");
      setApiKey("ollama");
    } else {
      setModel("");
      setBaseUrl("");
      setApiKey("");
    }
  };

  const handleSave = () => {
    if (provider === "groq" && !apiKey) {
      // Default free backend Groq configuration
      saveCustomModelConfig(null);
      toast.success("Using default zero-cost Groq engine");
    } else {
      saveCustomModelConfig({
        provider,
        model: model.trim(),
        baseUrl: baseUrl.trim(),
        apiKey: apiKey.trim(),
      });
      toast.success(`Configured custom model: ${model || provider}`);
    }
    onOpenChange(false);
  };

  const handleReset = () => {
    selectProviderPreset("groq");
    saveCustomModelConfig(null);
    toast.success("Reset to free default Groq engine");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md bg-zinc-950 text-zinc-100 border-zinc-800 p-6 shadow-2xl">
        <DialogHeader className="gap-1.5 pb-2 border-b border-zinc-800">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-zinc-800 flex items-center justify-center text-orange-400">
              <Cpu className="w-4 h-4" />
            </div>
            <div>
              <DialogTitle className="text-sm font-semibold text-white">
                AI Engine & Provider Settings
              </DialogTitle>
              <DialogDescription className="text-xs text-zinc-400">
                100% Free Default or Bring Your Own Local / Cloud LLM
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Provider Preset Buttons */}
          <div>
            <label className="text-xs font-medium text-zinc-300 block mb-1.5">
              Provider Engine
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => selectProviderPreset("groq")}
                className={`p-2 rounded-xl text-left border text-xs transition-all flex flex-col gap-1 ${
                  provider === "groq"
                    ? "bg-orange-500/10 border-orange-500 text-orange-400 font-medium"
                    : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span>Groq Free</span>
                  <Badge variant="outline" className="text-[9px] px-1 py-0 border-emerald-500/40 text-emerald-400">
                    $0 Free
                  </Badge>
                </div>
                <span className="text-[10px] text-zinc-400">Ultra-fast default</span>
              </button>

              <button
                type="button"
                onClick={() => selectProviderPreset("ollama")}
                className={`p-2 rounded-xl text-left border text-xs transition-all flex flex-col gap-1 ${
                  provider === "ollama"
                    ? "bg-orange-500/10 border-orange-500 text-orange-400 font-medium"
                    : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span>Ollama</span>
                  <Badge variant="outline" className="text-[9px] px-1 py-0 border-blue-500/40 text-blue-400">
                    Local
                  </Badge>
                </div>
                <span className="text-[10px] text-zinc-400">Offline & private</span>
              </button>

              <button
                type="button"
                onClick={() => selectProviderPreset("custom")}
                className={`p-2 rounded-xl text-left border text-xs transition-all flex flex-col gap-1 ${
                  provider === "custom"
                    ? "bg-orange-500/10 border-orange-500 text-orange-400 font-medium"
                    : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span>Custom / BYOK</span>
                </div>
                <span className="text-[10px] text-zinc-400">OpenAI / OpenRouter</span>
              </button>
            </div>
          </div>

          {/* Model Name */}
          <div>
            <label className="text-xs font-medium text-zinc-300 block mb-1">
              Model Identifier
            </label>
            <Input
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="e.g. llama-3.3-70b-versatile or llama3:latest"
              className="text-xs bg-zinc-900 border-zinc-800 text-white"
            />
          </div>

          {/* Base URL */}
          <div>
            <label className="text-xs font-medium text-zinc-300 block mb-1">
              Base URL
            </label>
            <Input
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://api.groq.com/openai/v1 or http://localhost:11434/v1"
              className="text-xs bg-zinc-900 border-zinc-800 text-white"
            />
          </div>

          {/* API Key */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-zinc-300">
                API Key {provider === "groq" ? "(Optional)" : ""}
              </label>
              <span className="text-[10px] text-zinc-500">Stored locally in browser</span>
            </div>
            <Input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={provider === "groq" ? "Leave blank to use server's free key" : "Your API Key"}
              className="text-xs bg-zinc-900 border-zinc-800 text-white"
            />
          </div>

          <div className="p-2.5 rounded-lg bg-zinc-900/50 border border-zinc-800/80 flex items-start gap-2 text-[11px] text-zinc-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              SlideOS Copilot works out-of-the-box for free. No credit card is required.
            </span>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0 pt-2 border-t border-zinc-800">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleReset}
            className="text-xs text-zinc-400 hover:text-white"
          >
            Reset Default
          </Button>
          <Button
            size="sm"
            onClick={handleSave}
            className="text-xs bg-orange-600 hover:bg-orange-500 text-white"
          >
            Save Configuration
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
