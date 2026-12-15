import fs from "fs/promises";
import os from "os";
import path from "path";
import {
  LOCAL_AGENT_COMMANDS,
  LOCAL_AGENT_DEFAULT_MODEL,
  LOCAL_AGENT_IDS,
  LOCAL_AGENT_NAMES,
  usesAcpProtocol,
} from "./contracts.js";
import { runAcpAgent } from "./acpClient.js";
import { execShortCommand, resolveAgentExecutable } from "./processUtils.js";

const STATUS_TTL_MS = 20_000;
const PROBE_TIMEOUT_MS = 10_000;

const probeCache = new Map();

const EFFORT_LABELS = Object.freeze({
  minimal: ["Minimal", "Fastest replies"],
  low: ["Low", "Answers fastest"],
  medium: ["Medium", "A balanced middle ground"],
  high: ["High", "Thinks longer before editing"],
  xhigh: ["Extra high", "Maximum reasoning depth"],
});

function formatEffortChoice(id) {
  const key = String(id || "").toLowerCase();
  const mapped = EFFORT_LABELS[key];
  if (mapped) {
    return { id: String(id), label: mapped[0], description: mapped[1] };
  }
  const label = key ? key[0].toUpperCase() + key.slice(1) : "Default";
  return { id: String(id), label, description: "" };
}

function withDefaultChoice(choices = [], defaultDescription = "Default setting") {
  return [
    { id: LOCAL_AGENT_DEFAULT_MODEL, label: "Default", description: defaultDescription },
    ...choices,
  ];
}

function inferModelGroup(agentId, modelId, label) {
  if (agentId === "opencode" && String(modelId).includes("/")) {
    return String(modelId).split("/")[0];
  }
  const firstWord = String(label || "").trim().split(/\s+/)[0];
  if (["Gemini", "Claude", "GPT"].includes(firstWord)) {
    return firstWord;
  }
  return undefined;
}

/**
 * Parse top-level `key = "value"` from TOML before the first `[section]`.
 */
export function parseTomlTopLevelString(source = "", key) {
  const top = String(source || "").split(/^\s*\[/m)[0] || "";
  const regex = new RegExp(`^\\s*${key}\\s*=\\s*["']([^"']+)["']`, "m");
  const match = top.match(regex);
  return match?.[1]?.trim() || null;
}

/**
 * Build Claude Code model list + effort choices from local settings and aliases.
 */
export async function readClaudeModels(env = process.env) {
  const home = env.HOME || env.USERPROFILE || os.homedir();
  const configDir = env.CLAUDE_CONFIG_DIR || path.join(home, ".claude");
  let configured = env.ANTHROPIC_MODEL?.trim() || null;

  try {
    const raw = await fs.readFile(path.join(configDir, "settings.json"), "utf8");
    const parsed = JSON.parse(raw);
    if (!configured) {
      configured = parsed?.model || parsed?.env?.ANTHROPIC_MODEL || null;
    }
  } catch {
    // Settings file optional
  }

  const claudeEfforts = withDefaultChoice(
    [
      formatEffortChoice("low"),
      formatEffortChoice("medium"),
      formatEffortChoice("high"),
      formatEffortChoice("xhigh"),
    ],
    "Whatever Claude is set to"
  );

  const aliases = [
    { id: "sonnet", label: "Sonnet", description: "Fast everyday model for presentation editing" },
    { id: "opus", label: "Opus", description: "Deepest reasoning for narrative and deck restructuring" },
    { id: "haiku", label: "Haiku", description: "Quickest lightweight edits and notes" },
  ];

  const models = [
    {
      id: LOCAL_AGENT_DEFAULT_MODEL,
      label: "Default",
      description: configured
        ? `Your Claude setting: ${configured}`
        : "Whatever Claude is set to",
      efforts: claudeEfforts,
    },
    ...aliases.map((m) => ({ ...m, efforts: claudeEfforts })),
  ];

  if (configured && !aliases.some((a) => a.id === configured)) {
    models.splice(1, 0, {
      id: configured,
      label: configured,
      description: "Configured in your Claude settings",
      efforts: claudeEfforts,
    });
  }

  return models;
}

/**
 * Build Codex model list + supported reasoning efforts from `$CODEX_HOME/models_cache.json`
 * and `$CODEX_HOME/config.toml`, matching Underleaf's `models.rs`.
 */
export async function readCodexModels(env = process.env) {
  const home = env.HOME || env.USERPROFILE || os.homedir();
  const codexHome = env.CODEX_HOME || path.join(home, ".codex");

  let cache = null;
  let configToml = "";
  try {
    const raw = await fs.readFile(path.join(codexHome, "models_cache.json"), "utf8");
    cache = JSON.parse(raw);
  } catch {
    // Cache file optional
  }
  try {
    configToml = await fs.readFile(path.join(codexHome, "config.toml"), "utf8");
  } catch {
    // Config file optional
  }

  const rawEntries = Array.isArray(cache?.models) ? cache.models : [];
  const listed = rawEntries
    .filter(
      (entry) =>
        entry &&
        typeof (entry.slug || entry.id) === "string" &&
        (!entry.visibility || entry.visibility === "list")
    )
    .sort((a, b) => (Number(a.priority) || 0) - (Number(b.priority) || 0));

  const models = listed.map((entry) => {
    const slug = String(entry.slug || entry.id);
    const label = String(entry.display_name || "").trim() || slug;
    const description = String(entry.description || "");
    const rawEfforts = Array.isArray(entry.supported_reasoning_levels)
      ? entry.supported_reasoning_levels
          .map((item) => (typeof item === "string" ? item : item?.effort))
          .filter(Boolean)
          .map(formatEffortChoice)
      : [];

    return {
      id: slug,
      label,
      description,
      ...(rawEfforts.length > 0
        ? { efforts: withDefaultChoice(rawEfforts, "Whatever Codex is set to") }
        : {}),
    };
  });

  const configuredModel = parseTomlTopLevelString(configToml, "model");
  const configuredEffort = parseTomlTopLevelString(configToml, "model_reasoning_effort");
  const matched = configuredModel ? models.find((m) => m.id === configuredModel) : null;
  const defaultModelName = matched?.label || configuredModel;

  const fallbackEfforts = [
    formatEffortChoice("low"),
    formatEffortChoice("medium"),
    formatEffortChoice("high"),
  ];
  const baseEfforts = matched?.efforts
    ? matched.efforts.slice(1)
    : models[0]?.efforts
      ? models[0].efforts.slice(1)
      : fallbackEfforts;

  const effortLabel = configuredEffort ? formatEffortChoice(configuredEffort).label : null;

  return [
    {
      id: LOCAL_AGENT_DEFAULT_MODEL,
      label: "Default",
      description: defaultModelName
        ? `Your Codex setting: ${defaultModelName}`
        : "Whatever Codex is set to",
      efforts: withDefaultChoice(
        baseEfforts,
        effortLabel ? `Your Codex setting: ${effortLabel}` : "Whatever Codex is set to"
      ),
    },
    ...models,
  ];
}

/**
 * Convert ACP session config options (`ConfigSelect`) into `LocalAgentModel[]`.
 */
export function buildAcpModels(agentId, selects = []) {
  const name = LOCAL_AGENT_NAMES[agentId] || agentId;
  const modelSelect = selects.find((s) => s.kind === "model");
  const effortSelect = selects.find((s) => s.kind === "effort");

  const efforts = effortSelect?.values?.length
    ? withDefaultChoice(
        effortSelect.values.map((v) => ({
          id: v.id,
          label: v.label || formatEffortChoice(v.id).label,
          description: v.description || "",
        })),
        `Whatever ${name} is set to`
      )
    : undefined;

  const currentModel = modelSelect?.values?.find((v) => v.id === modelSelect.current);
  const models = [
    {
      id: LOCAL_AGENT_DEFAULT_MODEL,
      label: "Default",
      description: currentModel?.label
        ? `Your ${name} setting: ${currentModel.label}`
        : `Whatever ${name} is set to`,
      ...(efforts ? { efforts } : {}),
    },
  ];

  if (modelSelect?.values?.length) {
    for (const v of modelSelect.values) {
      if (!v.id || v.id.length > 128) continue;
      const group = v.group || inferModelGroup(agentId, v.id, v.label);
      models.push({
        id: v.id,
        label: v.label || v.id,
        description: v.description || "",
        ...(group ? { group } : {}),
        ...(efforts ? { efforts } : {}),
      });
    }
  }

  return models;
}

async function probeCliAuth(agentId, execInfo) {
  if (agentId === "claude") {
    const res = await execShortCommand(execInfo, ["auth", "status"], { timeoutMs: PROBE_TIMEOUT_MS });
    const match = res.stdout.match(/"loggedIn"\s*:\s*(true|false)/);
    if (match) return match[1] === "true";
    const combined = `${res.stdout}\n${res.stderr}`.toLowerCase();
    if (/logged in|authenticated/i.test(combined)) return !/not logged in/i.test(combined);
    return res.ok ? true : false;
  }

  if (agentId === "codex") {
    const res = await execShortCommand(execInfo, ["login", "status"], { timeoutMs: PROBE_TIMEOUT_MS });
    const combined = `${res.stdout}\n${res.stderr}`.toLowerCase();
    return res.ok && !/not logged in|logged out|unauthenticated/i.test(combined);
  }

  return undefined;
}

async function probeSingleAgent(agentId, { force = false } = {}) {
  if (!force) {
    const cached = probeCache.get(agentId);
    if (cached && Date.now() - cached.at < STATUS_TTL_MS) {
      return cached.value;
    }
  }

  const command = LOCAL_AGENT_COMMANDS[agentId];
  const resolved = await resolveAgentExecutable(command, { forceRefresh: force });
  if (!resolved?.found) {
    const result = {
      id: agentId,
      name: LOCAL_AGENT_NAMES[agentId],
      available: false,
      models:
        agentId === "claude"
          ? await readClaudeModels()
          : agentId === "codex"
            ? await readCodexModels()
            : buildAcpModels(agentId, []),
    };
    probeCache.set(agentId, { at: Date.now(), value: result });
    return result;
  }

  let signedIn;
  let selects = [];

  if (usesAcpProtocol(agentId)) {
    const acpRes = await runAcpAgent({
      command,
      agentName: LOCAL_AGENT_NAMES[agentId],
      prompt: null,
      denyAll: true,
      timeoutMs: PROBE_TIMEOUT_MS,
    });
    selects = acpRes.selects || [];
    if (agentId === "opencode") {
      // OpenCode offers free built-in models without requiring sign-in
      signedIn = undefined;
    } else if (acpRes.signedOut) {
      signedIn = false;
    } else if (acpRes.ok) {
      signedIn = true;
    }
  } else {
    signedIn = await probeCliAuth(agentId, resolved);
  }

  const models = usesAcpProtocol(agentId)
    ? buildAcpModels(agentId, selects)
    : agentId === "claude"
      ? await readClaudeModels()
      : await readCodexModels();

  const result = {
    id: agentId,
    name: LOCAL_AGENT_NAMES[agentId],
    available: true,
    ...(signedIn !== undefined ? { signedIn } : {}),
    models,
  };

  probeCache.set(agentId, { at: Date.now(), value: result });
  return result;
}

/**
 * Discover all 4 local PC agents concurrently (`claude`, `codex`, `antigravity`, `opencode`).
 */
export async function discoverAllLocalAgents({ force = false } = {}) {
  return Promise.all(LOCAL_AGENT_IDS.map((id) => probeSingleAgent(id, { force })));
}

/**
 * Clear cached discovery probes (called after setup install/login or manual refresh).
 */
export function forgetAgentStatus() {
  probeCache.clear();
}
