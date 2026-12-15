import { create } from "zustand";
import { LOCAL_AGENT_DEFAULT_MODEL, LOCAL_AGENT_IDS } from "./contracts";

const AGENTS_OFF_KEY = "slideos:agents-off";
const MODELS_OFF_KEY = "slideos:models-off";

export function modelKey(agent, model) {
  return `${agent}:${model}`;
}

function readOffList(key, valid) {
  try {
    const raw = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(raw) ? raw.filter(valid) : [];
  } catch {
    return [];
  }
}

function writeOffList(key, list) {
  try {
    window.localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Session-scoped fallback if storage unavailable
  }
}

export const useEnabledAgents = create((set) => ({
  off: readOffList(AGENTS_OFF_KEY, (x) => typeof x === "string" && LOCAL_AGENT_IDS.includes(x)),
  modelsOff: readOffList(MODELS_OFF_KEY, (x) => typeof x === "string" && x.includes(":")),
  setEnabled(agent, enabled) {
    set((state) => {
      const next = enabled
        ? state.off.filter((x) => x !== agent)
        : state.off.includes(agent)
          ? state.off
          : [...state.off, agent];
      writeOffList(AGENTS_OFF_KEY, next);
      return { off: next };
    });
  },
  setModelEnabled(agent, model, enabled) {
    const key = modelKey(agent, model);
    set((state) => {
      const next = enabled
        ? state.modelsOff.filter((x) => x !== key)
        : state.modelsOff.includes(key)
          ? state.modelsOff
          : [...state.modelsOff, key];
      writeOffList(MODELS_OFF_KEY, next);
      return { modelsOff: next };
    });
  },
}));

export function isAgentEnabled(off = [], agent) {
  return !off.includes(agent);
}

export function usableAgents(agents = [], off = []) {
  return (agents || []).filter(
    (a) => a.available && a.signedIn !== false && isAgentEnabled(off, a.id)
  );
}

export function usableModels(agent, modelsOff = []) {
  return (agent.models || []).filter(
    (m) => m.id === LOCAL_AGENT_DEFAULT_MODEL || !modelsOff.includes(modelKey(agent.id, m.id))
  );
}
