import { execFile } from "child_process";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { resolveBinaryCommand, runSpawnedCli } from "./cliAdapters.js";

const DISCOVERY_CACHE_TTL_MS = 15000;
let cachedDiscovery = null;
let cachedAt = 0;

const DEFAULT_AGY_MODELS = [
  "default",
  "gemini-4-hydrogen-high",
  "gemini-4-hydrogen-xhigh",
  "gemini-4-hydrogen-medium",
  "gemini-4-hydrogen-low",
];

const DEFAULT_CODEX_MODELS = ["default", "gpt-6-luna", "gpt-5.6-luna", "gpt-5.6-terra"];
const DEFAULT_CLAUDE_MODELS = ["default", "sonnet", "opus", "haiku"];
const DEFAULT_OPENCODE_MODELS = [
  "default",
  "opencode/big-pickle",
  "opencode/deepseek-v4.1-flash-free",
  "opencode/hy4-flash-free",
];

function checkCommandStatus(execInfo, args, timeoutMs = 5000) {
  return new Promise((resolve) => {
    const finalArgs = [...(execInfo.prefixArgs || []), ...args];
    execFile(
      execInfo.execPath,
      finalArgs,
      { cwd: os.tmpdir(), timeout: timeoutMs, windowsHide: true },
      (err, stdout, stderr) => {
        resolve({
          ok: !err,
          stdout: String(stdout || ""),
          stderr: String(stderr || ""),
        });
      }
    );
  });
}

export function isLocalCliExecutionAllowed(overrideAllowLocalCli = null) {
  if (typeof overrideAllowLocalCli === "boolean") {
    return overrideAllowLocalCli;
  }
  return (
    process.env.NODE_ENV !== "production" ||
    process.env.ENABLE_LOCAL_CLI_PROVIDERS === "true"
  );
}

async function discoverAntigravityCli(forceRefresh) {
  const resolved = await resolveBinaryCommand("agy", { forceRefresh });
  if (!resolved?.found) {
    return {
      id: "antigravity-cli",
      name: "Antigravity CLI (agy)",
      kind: "cli",
      installed: false,
      authenticated: false,
      defaultModel: "default",
      models: DEFAULT_AGY_MODELS,
      authHint: "Install Antigravity CLI and run `agy` once to sign in.",
    };
  }

  const [versionRes, modelsRes] = await Promise.all([
    checkCommandStatus(resolved, ["--version"]),
    checkCommandStatus(resolved, ["models"], 6000),
  ]);

  const parsedModels = modelsRes.ok
    ? modelsRes.stdout
        .split(/\r?\n/)
        .map((line) => line.trim().split(/\s+/)[0])
        .filter((slug) => /^[a-z0-9][a-z0-9._-]+$/i.test(slug))
    : [];
  const models = parsedModels.length > 0
    ? ["default", ...new Set(parsedModels)]
    : DEFAULT_AGY_MODELS;

  return {
    id: "antigravity-cli",
    name: "Antigravity CLI (agy)",
    kind: "cli",
    installed: true,
    authenticated: versionRes.ok ? true : null,
    version: versionRes.stdout.trim() || undefined,
    defaultModel: "default",
    models,
    authHint: "Uses your signed-in Antigravity CLI session. If unauthenticated, run `agy` in terminal.",
  };
}

async function readCodexLocalModels() {
  const codexDir = path.join(os.homedir(), ".codex");
  const discovered = [];

  try {
    const configToml = await fs.readFile(path.join(codexDir, "config.toml"), "utf8");
    const modelMatch = configToml.match(/^\s*model\s*=\s*["']([^"']+)["']/m);
    if (modelMatch?.[1]) {
      discovered.push(modelMatch[1].trim());
    }
  } catch {
    // Ignore missing config.toml
  }

  try {
    const cacheRaw = await fs.readFile(path.join(codexDir, "models_cache.json"), "utf8");
    const parsed = JSON.parse(cacheRaw);
    const cacheModels = Array.isArray(parsed?.models)
      ? parsed.models.map((m) => m?.slug || m?.id).filter(Boolean)
      : [];
    for (const slug of cacheModels) {
      if (!discovered.includes(slug)) discovered.push(slug);
    }
  } catch {
    // Ignore missing models_cache.json
  }

  return discovered.length > 0
    ? ["default", ...new Set(discovered)].slice(0, 12)
    : DEFAULT_CODEX_MODELS;
}

async function discoverCodexCli(forceRefresh) {
  const resolved = await resolveBinaryCommand("codex", { forceRefresh });
  if (!resolved?.found) {
    return {
      id: "codex-cli",
      name: "OpenAI Codex CLI",
      kind: "cli",
      installed: false,
      authenticated: false,
      defaultModel: "default",
      models: DEFAULT_CODEX_MODELS,
      authHint: "Install `@openai/codex` and run `codex login` to sign in with ChatGPT.",
    };
  }

  const [statusRes, models] = await Promise.all([
    checkCommandStatus(resolved, ["login", "status"]),
    readCodexLocalModels(),
  ]);
  const combined = `${statusRes.stdout}\n${statusRes.stderr}`.toLowerCase();
  const loggedIn =
    statusRes.ok &&
    !/not logged in|logged out|unauthenticated/i.test(combined);

  return {
    id: "codex-cli",
    name: "OpenAI Codex CLI",
    kind: "cli",
    installed: true,
    authenticated: loggedIn,
    defaultModel: "default",
    models,
    authHint: loggedIn
      ? "Signed in via Codex CLI."
      : "Run `codex login` in your terminal to sign in with your ChatGPT account.",
  };
}

async function discoverClaudeCli(forceRefresh) {
  const resolved = await resolveBinaryCommand("claude", { forceRefresh });
  if (!resolved?.found) {
    return {
      id: "claude-cli",
      name: "Claude Code CLI",
      kind: "cli",
      installed: false,
      authenticated: false,
      defaultModel: "default",
      models: DEFAULT_CLAUDE_MODELS,
      authHint: "Install Claude Code CLI and run `claude auth login` (or `claude`) to sign in.",
    };
  }

  const [statusRes, settingsRaw] = await Promise.all([
    checkCommandStatus(resolved, ["auth", "status"]),
    fs.readFile(path.join(os.homedir(), ".claude", "settings.json"), "utf8").catch(() => ""),
  ]);
  const combined = `${statusRes.stdout}\n${statusRes.stderr}`;
  let authenticated = null;
  let authMethod = null;
  try {
    const parsed = JSON.parse(statusRes.stdout.trim());
    if (typeof parsed?.loggedIn === "boolean") {
      authenticated = parsed.loggedIn;
      authMethod = parsed.authMethod || null;
    }
  } catch {
    const lower = combined.toLowerCase();
    if (statusRes.ok && /logged in|authenticated|"loggedin":\s*true/i.test(lower)) {
      authenticated = !/not logged in|"loggedin":\s*false/i.test(lower);
    } else if (!statusRes.ok && /not logged in|unauthenticated/i.test(lower)) {
      authenticated = false;
    }
  }

  const models = [...DEFAULT_CLAUDE_MODELS];
  try {
    const settings = settingsRaw ? JSON.parse(settingsRaw) : null;
    const configured = settings?.model || settings?.env?.ANTHROPIC_MODEL;
    if (configured && !models.includes(configured)) {
      models.splice(1, 0, configured);
    }
  } catch {
    // Ignore malformed settings.json
  }

  const customBase = process.env.ANTHROPIC_BASE_URL ? ` via ${process.env.ANTHROPIC_BASE_URL}` : "";

  return {
    id: "claude-cli",
    name: "Claude Code CLI",
    kind: "cli",
    installed: true,
    authenticated,
    defaultModel: "default",
    models,
    authHint:
      authenticated === false
        ? "Run `claude auth login` in your terminal to authenticate."
        : `Uses your signed-in Claude Code CLI session${authMethod ? ` (${authMethod}${customBase})` : ""}.`,
  };
}

async function discoverOpencodeCli(forceRefresh) {
  const resolved = await resolveBinaryCommand("opencode", { forceRefresh });
  if (!resolved?.found) {
    return {
      id: "opencode-cli",
      name: "OpenCode CLI",
      kind: "cli",
      installed: false,
      authenticated: false,
      defaultModel: "default",
      models: DEFAULT_OPENCODE_MODELS,
      authHint: "Install OpenCode (`npm i -g opencode-ai`) and run `opencode auth` to connect providers.",
    };
  }

  const [authRes, modelsRes] = await Promise.all([
    checkCommandStatus(resolved, ["auth", "list"], 7000),
    checkCommandStatus(resolved, ["models"], 9000),
  ]);

  const rawModels = modelsRes.ok
    ? modelsRes.stdout
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => /^[a-z0-9._-]+\/[a-z0-9._:-]+$/i.test(line))
    : [];

  // Prioritize free OpenCode models and common fast picks without flooding the UI
  const prioritized = [
    ...rawModels.filter((m) => m.endsWith("-free") || m === "opencode/big-pickle"),
    ...rawModels.filter((m) => !m.endsWith("-free") && m !== "opencode/big-pickle"),
  ];
  const models = prioritized.length > 0
    ? ["default", ...new Set(prioritized)].slice(0, 18)
    : DEFAULT_OPENCODE_MODELS;

  const authText = `${authRes.stdout}\n${authRes.stderr}`;
  const hasCreds = authRes.ok && /\d+\s+credential|\d+\s+environment|opencode|anthropic|openai/i.test(authText);

  return {
    id: "opencode-cli",
    name: "OpenCode CLI",
    kind: "cli",
    installed: true,
    authenticated: hasCreds || rawModels.some((m) => m.startsWith("opencode/")),
    defaultModel: "default",
    models,
    authHint: hasCreds
      ? "Uses your configured OpenCode CLI providers & free OpenCode Zen models."
      : "Run `opencode auth login` or use free `opencode/*` models.",
  };
}

async function discoverOllama(ollamaBaseUrl = "http://127.0.0.1:11434") {
  const base = String(ollamaBaseUrl || "http://127.0.0.1:11434").replace(/\/v1\/?$/, "").replace(/\/+$/, "");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);

  try {
    const res = await fetch(`${base}/api/tags`, { signal: controller.signal });
    if (!res.ok) {
      return {
        id: "ollama",
        name: "Ollama (Local)",
        kind: "local-http",
        installed: false,
        authenticated: false,
        models: [],
        defaultModel: "llama3:latest",
      };
    }
    const data = await res.json();
    const models = Array.isArray(data?.models)
      ? data.models.map((m) => m?.name).filter(Boolean)
      : [];
    return {
      id: "ollama",
      name: "Ollama (Local)",
      kind: "local-http",
      installed: true,
      authenticated: true,
      models,
      defaultModel: models[0] || "llama3:latest",
    };
  } catch {
    return {
      id: "ollama",
      name: "Ollama (Local)",
      kind: "local-http",
      installed: false,
      authenticated: false,
      models: [],
      defaultModel: "llama3:latest",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function discoverProviders({
  force = false,
  allowLocalCli = null,
} = {}) {
  const localCliEnabled = isLocalCliExecutionAllowed(allowLocalCli);

  if (!force && cachedDiscovery && Date.now() - cachedAt < DISCOVERY_CACHE_TTL_MS && allowLocalCli === null) {
    return cachedDiscovery;
  }

  const [agy, codex, claude, opencode, ollama] = await Promise.all([
    localCliEnabled
      ? discoverAntigravityCli(force)
      : Promise.resolve({
          id: "antigravity-cli",
          name: "Antigravity CLI (agy)",
          kind: "cli",
          installed: false,
          authenticated: false,
          requiresBridge: true,
          defaultModel: "default",
          models: DEFAULT_AGY_MODELS,
          authHint: "Start slideos-bridge on your PC to connect local Antigravity CLI.",
        }),
    localCliEnabled
      ? discoverCodexCli(force)
      : Promise.resolve({
          id: "codex-cli",
          name: "OpenAI Codex CLI",
          kind: "cli",
          installed: false,
          authenticated: false,
          requiresBridge: true,
          defaultModel: "default",
          models: DEFAULT_CODEX_MODELS,
          authHint: "Start slideos-bridge on your PC to connect local Codex CLI.",
        }),
    localCliEnabled
      ? discoverClaudeCli(force)
      : Promise.resolve({
          id: "claude-cli",
          name: "Claude Code CLI",
          kind: "cli",
          installed: false,
          authenticated: false,
          requiresBridge: true,
          defaultModel: "default",
          models: DEFAULT_CLAUDE_MODELS,
          authHint: "Start slideos-bridge on your PC to connect local Claude Code CLI.",
        }),
    localCliEnabled
      ? discoverOpencodeCli(force)
      : Promise.resolve({
          id: "opencode-cli",
          name: "OpenCode CLI",
          kind: "cli",
          installed: false,
          authenticated: false,
          requiresBridge: true,
          defaultModel: "default",
          models: DEFAULT_OPENCODE_MODELS,
          authHint: "Start slideos-bridge on your PC to connect local OpenCode CLI.",
        }),
    localCliEnabled
      ? discoverOllama()
      : Promise.resolve({
          id: "ollama",
          name: "Ollama (Local)",
          kind: "local-http",
          installed: false,
          authenticated: false,
          requiresBridge: true,
          models: [],
          defaultModel: "llama3:latest",
        }),
  ]);

  const result = {
    localCliEnabled,
    providers: [
      agy,
      codex,
      claude,
      opencode,
      ollama,
      {
        id: "groq",
        name: "Groq Free",
        kind: "cloud",
        installed: true,
        authenticated: Boolean(process.env.GROQ_API_KEY),
        hasServerKey: Boolean(process.env.GROQ_API_KEY),
        defaultModel: "openai/gpt-oss-120b",
        models: ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "llama-3.3-70b-versatile"],
      },
      {
        id: "gemini",
        name: "Google Gemini (AI Studio)",
        kind: "cloud",
        installed: true,
        authenticated: Boolean(process.env.GEMINI_API_KEY),
        hasServerKey: Boolean(process.env.GEMINI_API_KEY),
        defaultModel: "gemini-2.5-flash",
        models: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"],
      },
      {
        id: "openai",
        name: "OpenAI / GPT",
        kind: "cloud",
        installed: true,
        authenticated: false,
        defaultModel: "gpt-4o-mini",
        models: ["gpt-4.1", "gpt-4o", "gpt-4o-mini", "o4-mini"],
      },
      {
        id: "anthropic",
        name: "Anthropic Claude API",
        kind: "cloud",
        installed: true,
        authenticated: false,
        defaultModel: "claude-sonnet-4-20250514",
        models: ["claude-sonnet-4-20250514", "claude-3-7-sonnet-latest", "claude-3-5-haiku-latest"],
      },
      {
        id: "custom",
        name: "Custom / OpenRouter",
        kind: "cloud",
        installed: true,
        authenticated: false,
        defaultModel: "",
        models: [],
      },
    ],
    checkedAt: new Date().toISOString(),
  };

  if (allowLocalCli === null) {
    cachedDiscovery = result;
    cachedAt = Date.now();
  }

  return result;
}

export function clearDiscoveryCache() {
  cachedDiscovery = null;
  cachedAt = 0;
}

export { runSpawnedCli };
