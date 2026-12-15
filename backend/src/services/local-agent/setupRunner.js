import { spawn } from "child_process";
import os from "os";
import path from "path";
import { clipText, LOCAL_AGENT_COMMANDS, LOCAL_AGENT_NAMES } from "./contracts.js";
import { clearBinaryCache } from "../llm/cliAdapters.js";
import { forgetAgentStatus } from "./modelsDiscovery.js";
import {
  buildAgentChildEnv,
  killChildProcessTree,
  resolveAgentExecutable,
  resolveUserHome,
} from "./processUtils.js";

const INSTALL_TIMEOUT_MS = 10 * 60 * 1000;
const LOGIN_TIMEOUT_MS = 5 * 60 * 1000;

const ANSI_ESCAPE_RE = /\x1b\[[0-9;?]*[A-Za-z]/g;
const HTTPS_LINK_RE = /https:\/\/[^\s"'<>)\]]+/g;

export function stripAnsi(text = "") {
  return String(text || "").replace(ANSI_ESCAPE_RE, "").trim();
}

export function extractHttpsLinks(text = "") {
  const matches = String(text || "").match(HTTPS_LINK_RE) || [];
  return matches.map((u) => u.replace(/[.,;:]+$/, ""));
}

/**
 * Vendor-official installation commands per OS, matching Underleaf's `setup.rs`.
 */
export function getInstallCommands(agentId, { platform = process.platform, env = process.env, hasNpm = true } = {}) {
  const isWindows = platform === "win32";
  const home = resolveUserHome(env, platform);

  if (agentId === "claude") {
    return isWindows
      ? [{ execPath: "powershell.exe", args: ["-NoProfile", "-Command", "irm https://claude.ai/install.ps1 | iex"] }]
      : [{ execPath: "bash", args: ["-c", "curl -fsSL https://claude.ai/install.sh | bash"] }];
  }

  if (agentId === "antigravity") {
    return isWindows
      ? [
          { execPath: "powershell.exe", args: ["-NoProfile", "-Command", "irm https://antigravity.google/install.ps1 | iex"] },
          { execPath: "powershell.exe", args: ["-NoProfile", "-Command", "irm https://antigravity.google/cli/install.ps1 | iex"] },
        ]
      : [
          { execPath: "bash", args: ["-c", "curl -fsSL https://antigravity.google/cli/install.sh | bash"] },
          { execPath: "bash", args: ["-c", "curl -fsSL https://antigravity.google/install.sh | bash"] },
        ];
  }

  if (agentId === "opencode") {
    const cmds = [];
    if (isWindows) {
      if (hasNpm) {
        cmds.push({ execPath: "cmd.exe", args: ["/d", "/c", "npm", "install", "-g", "opencode-ai"] });
      }
    } else {
      cmds.push({ execPath: "bash", args: ["-c", "curl -fsSL https://opencode.ai/v2/install | bash"] });
      cmds.push({ execPath: "bash", args: ["-c", "curl -fsSL https://opencode.ai/install | bash"] });
      if (hasNpm) {
        cmds.push({
          execPath: "npm",
          args: ["install", "-g", "--prefix", path.join(home, ".local"), "opencode-ai"],
        });
      }
    }
    return cmds;
  }

  if (agentId === "codex") {
    const cmds = [];
    if (hasNpm) {
      if (isWindows) {
        cmds.push({ execPath: "cmd.exe", args: ["/d", "/c", "npm", "install", "-g", "@openai/codex"] });
      } else {
        cmds.push({
          execPath: "npm",
          args: ["install", "-g", "--prefix", path.join(home, ".local"), "@openai/codex"],
        });
      }
    }
    if (!isWindows) {
      cmds.push({ execPath: "brew", args: ["install", "codex"] });
    }
    return cmds;
  }

  return [];
}

/**
 * Browser-based sign-in command for an installed agent.
 */
export function getLoginArgs(agentId) {
  switch (agentId) {
    case "claude":
      return ["auth", "login"];
    case "codex":
      return ["login"];
    case "antigravity":
      return ["acp", "--login"];
    case "opencode":
      return ["auth", "login"];
    default:
      return ["login"];
  }
}

function runStreamingStep(execPath, args, { timeoutMs, emitLinks, signal, onEvent }) {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      return resolve({ ok: false, cancelled: true });
    }

    const child = spawn(execPath, args, {
      cwd: os.tmpdir(),
      env: buildAgentChildEnv(),
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let lastLine = "";
    const sentLinks = new Set();
    let settled = false;
    let outBuf = "";
    let errBuf = "";

    const handleLine = (raw) => {
      const text = stripAnsi(raw);
      if (!text) return;
      lastLine = text;
      onEvent?.({ type: "log", text: clipText(text, 300) });
      if (emitLinks) {
        for (const url of extractHttpsLinks(text)) {
          if (!sentLinks.has(url)) {
            sentLinks.add(url);
            onEvent?.({ type: "link", url });
          }
        }
      }
    };

    const flushBuffer = (buf, chunk, setBuf) => {
      const combined = buf + chunk.toString("utf8");
      const lines = combined.split(/\r?\n|\r/);
      setBuf(lines.pop() || "");
      for (const line of lines) handleLine(line);
    };

    const cleanup = () => {
      clearTimeout(timer);
      if (signal && onAbort) signal.removeEventListener("abort", onAbort);
    };

    const finish = (res) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(res);
    };

    const onAbort = () => {
      killChildProcessTree(child);
      finish({ ok: false, cancelled: true });
    };

    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
    }

    const timer = setTimeout(() => {
      killChildProcessTree(child);
      finish({ ok: false, error: `Command timed out after ${Math.round(timeoutMs / 1000)}s.` });
    }, timeoutMs);

    child.stdout?.on("data", (c) => flushBuffer(outBuf, c, (v) => { outBuf = v; }));
    child.stderr?.on("data", (c) => flushBuffer(errBuf, c, (v) => { errBuf = v; }));

    child.on("error", (err) => {
      finish({ ok: false, error: err.message });
    });

    child.on("close", (code) => {
      if (outBuf.trim()) handleLine(outBuf);
      if (errBuf.trim()) handleLine(errBuf);
      if (code === 0) {
        return finish({ ok: true });
      }
      return finish({
        ok: false,
        error: lastLine || `Command exited with status ${code ?? "unknown"}.`,
      });
    });
  });
}

/**
 * Install an agent CLI or launch its browser sign-in flow, emitting NDJSON
 * `{ type: "log" | "link" | "done" }` events.
 */
export async function runAgentSetup({ agent, action, signal = null, onEvent = null }) {
  const name = LOCAL_AGENT_NAMES[agent] || agent;
  const command = LOCAL_AGENT_COMMANDS[agent];

  const finish = (ok, error = null) => {
    clearBinaryCache();
    forgetAgentStatus();
    onEvent?.({ type: "done", ok, ...(error ? { error } : {}) });
  };

  if (action === "login") {
    if (agent === "opencode") {
      return finish(
        false,
        "Run `opencode auth login` in a terminal to add a provider. OpenCode's free models work without signing in."
      );
    }

    const resolved = await resolveAgentExecutable(command, { forceRefresh: true });
    if (!resolved?.found) {
      return finish(false, `${name} is not installed yet.`);
    }

    const res = await runStreamingStep(
      resolved.execPath,
      [...(resolved.prefixArgs || []), ...getLoginArgs(agent)],
      { timeoutMs: LOGIN_TIMEOUT_MS, emitLinks: true, signal, onEvent }
    );

    if (res.cancelled) return finish(false, "Cancelled.");
    if (res.ok) return finish(true);
    return finish(false, res.error || `Signing in to ${name} did not finish.`);
  }

  const npmCheck = await resolveAgentExecutable("npm").catch(() => null);
  const commands = getInstallCommands(agent, { hasNpm: Boolean(npmCheck?.found) });
  if (commands.length === 0) {
    const hint =
      agent === "codex"
        ? "Codex installs with npm, which was not found. Install Node.js from nodejs.org, then try again."
        : `${name} cannot be installed automatically on this system.`;
    return finish(false, hint);
  }

  let lastError = null;
  for (const step of commands) {
    const res = await runStreamingStep(step.execPath, step.args, {
      timeoutMs: INSTALL_TIMEOUT_MS,
      emitLinks: false,
      signal,
      onEvent,
    });
    if (res.cancelled) return finish(false, "Cancelled.");
    if (res.ok) {
      clearBinaryCache();
      const installed = await resolveAgentExecutable(command, { forceRefresh: true });
      if (installed?.found) {
        return finish(true);
      }
      lastError = `${name} installed, but its command (${command}) was not found on PATH afterwards.`;
    } else {
      lastError = res.error;
    }
  }

  return finish(false, lastError || `${name} could not be installed.`);
}
