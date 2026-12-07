import { execFile } from "child_process";
import { resolveBinaryCommand, runSpawnedCli } from "./cliAdapters.js";

const DISCOVERY_CACHE_TTL_MS = 15000;
let cachedDiscovery = null;
let cachedAt = 0;

function checkCommandStatus(execInfo, args, timeoutMs = 5000) {
  return new Promise((resolve) => {
    const finalArgs = [...(execInfo.prefixArgs || []), ...args];
    execFile(
      execInfo.execPath,
      finalArgs,
      { timeout: timeoutMs, windowsHide: true },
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
      models: ["default", "gemini-3-pro", "gemini-3-flash"],
      authHint: "Install Antigravity CLI and run `agy` once to sign in.",
    };
  }

  const versionRes = await checkCommandStatus(resolved, ["--version"]);
  return {
    id: "antigravity-cli",
    name: "Antigravity CLI (agy)",
    kind: "cli",
    installed: true,
    authenticated: versionRes.ok ? true : null,
    version: versionRes.stdout.trim() || undefined,
    defaultModel: "default",
    models: ["default", "gemini-3-pro", "gemini-3-flash"],
    authHint: "Uses your signed-in Antigravity CLI session. If unauthenticated, run `agy` in terminal.",
  };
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
      models: ["default", "gpt-5.4", "gpt-5.3-codex", "o4-mini"],
      authHint: "Install `@openai/codex` and run `codex login` to sign in with ChatGPT.",
    };
  }

  const statusRes = await checkCommandStatus(resolved, ["login", "status"]);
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
    models: ["default", "gpt-5.4", "gpt-5.3-codex", "o4-mini"],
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
      models: ["default", "sonnet", "opus", "haiku"],
      authHint: "Install Claude Code CLI and run `claude auth login` (or `claude`) to sign in.",
    };
  }

  const statusRes = await checkCommandStatus(resolved, ["auth", "status"]);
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

  return {
    id: "claude-cli",
    name: "Claude Code CLI",
    kind: "cli",
    installed: true,
    authenticated,
    defaultModel: "default",
    models: ["default", "sonnet", "opus", "haiku"],
    authHint:
      authenticated === false
        ? "Run `claude auth login` in your terminal to authenticate."
        : `Uses your signed-in Claude Code CLI session${authMethod ? ` (${authMethod})` : ""}.`,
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

  const [agy, codex, claude, ollama] = await Promise.all([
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
          models: ["default", "gemini-3-pro", "gemini-3-flash"],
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
          models: ["default", "gpt-5.4", "gpt-5.3-codex", "o4-mini"],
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
          models: ["default", "sonnet", "opus", "haiku"],
          authHint: "Start slideos-bridge on your PC to connect local Claude Code CLI.",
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
