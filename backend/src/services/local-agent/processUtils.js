import { execFile } from "child_process";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { killChildProcessTree, resolveBinaryCommand } from "../llm/cliAdapters.js";

/**
 * Resolve the user's real home directory across OS quirks (for example on Windows
 * when Cadence/SPB or Git sets `HOME` to `AppData/Roaming/SPB_Data` while user
 * configs like `.codex` and `.claude` live under `USERPROFILE`).
 */
export function resolveUserHome(env = process.env, platform = process.platform) {
  if (platform === "win32") {
    if (env?.USERPROFILE) return env.USERPROFILE;
    if (env !== process.env && env?.HOME) return env.HOME;
    return os.homedir() || env?.HOME || "";
  }
  return env?.HOME || env?.USERPROFILE || os.homedir() || "";
}

/**
 * Normalize environment variables passed to spawned CLI/ACP agents so tools find
 * user-level credentials (`~/.codex`, `~/.claude`, `~/.local/share/opencode`)
 * reliably even when Windows `HOME` differs from `USERPROFILE`.
 */
export function buildAgentChildEnv(env = process.env, platform = process.platform) {
  const home = resolveUserHome(env, platform);
  if (platform === "win32" && home) {
    return { ...env, HOME: home, USERPROFILE: env?.USERPROFILE || home };
  }
  return env;
}

/**
 * Extra user-level installation directories checked beyond PATH, matching
 * Underleaf's setup/install locations across Windows, macOS, and Linux.
 */
export function extraInstallDirs(env = process.env, platform = process.platform) {
  const home = resolveUserHome(env, platform);
  if (platform === "win32") {
    const localAppData = env.LOCALAPPDATA || path.join(home, "AppData", "Local");
    const appData = env.APPDATA || path.join(home, "AppData", "Roaming");
    return [
      path.join(localAppData, "agy", "bin"),
      path.join(localAppData, "Programs", "Antigravity", "bin"),
      path.join(appData, "npm"),
      path.join(home, ".local", "bin"),
      path.join(home, ".claude", "local"),
      path.join(home, ".opencode", "bin"),
      path.join(home, ".antigravity", "bin"),
    ];
  }
  return [
    path.join(home, ".local", "bin"),
    path.join(home, ".antigravity", "bin"),
    path.join(home, ".opencode", "bin"),
    path.join(home, ".claude", "local"),
    "/opt/homebrew/bin",
    "/usr/local/bin",
  ];
}

async function unwrapCmdShim(resolvedPath, platform = process.platform) {
  if (platform !== "win32" || !/\.(cmd|bat)$/i.test(resolvedPath)) {
    return { execPath: resolvedPath, prefixArgs: [] };
  }

  try {
    const content = await fs.readFile(resolvedPath, "utf8");
    const jsMatch = content.match(/"?(?:%~dp0|%dp0%)[\\/]([^"\r\n]+\.(?:js|mjs|cjs))"?/i);
    if (jsMatch?.[1]) {
      const script = path.resolve(path.dirname(resolvedPath), jsMatch[1]);
      await fs.access(script);
      return { execPath: process.execPath, prefixArgs: [script] };
    }
    const exeMatch = content.match(/"?(?:%~dp0|%dp0%)[\\/]([^"\r\n]+\.exe)"?/i);
    if (exeMatch?.[1]) {
      const exe = path.resolve(path.dirname(resolvedPath), exeMatch[1]);
      await fs.access(exe);
      return { execPath: exe, prefixArgs: [] };
    }
  } catch {
    // Fall back to ComSpec wrapper below
  }

  return {
    execPath: process.env.ComSpec || "cmd.exe",
    prefixArgs: ["/d", "/s", "/c", resolvedPath],
  };
}

/**
 * Resolve a local agent executable (`claude`, `codex`, `agy`, `opencode`),
 * checking PATH via `cliAdapters.js` and falling back to vendor install folders.
 */
export async function resolveAgentExecutable(command, { forceRefresh = false } = {}) {
  const fromPath = await resolveBinaryCommand(command, { forceRefresh });
  if (fromPath?.found) return fromPath;

  const exts = process.platform === "win32" ? [".exe", ".cmd", ""] : [""];
  for (const dir of extraInstallDirs()) {
    for (const ext of exts) {
      const candidate = path.join(dir, `${command}${ext}`);
      try {
        await fs.access(candidate);
        const launch = await unwrapCmdShim(candidate);
        return { found: true, rawPath: candidate, ...launch, useShell: false };
      } catch {
        // Continue probing
      }
    }
  }
  return null;
}

/**
 * Execute a short command and return `{ ok, code, stdout, stderr }` without throwing.
 */
export function execShortCommand(execInfo, args = [], { cwd = os.tmpdir(), env = buildAgentChildEnv(), timeoutMs = 8000 } = {}) {
  return new Promise((resolve) => {
    const finalArgs = [...(execInfo.prefixArgs || []), ...args];
    execFile(
      execInfo.execPath,
      finalArgs,
      { cwd, env, timeout: timeoutMs, windowsHide: true, maxBuffer: 2 * 1024 * 1024 },
      (err, stdout, stderr) => {
        resolve({
          ok: !err,
          code: typeof err?.code === "number" ? err.code : err ? 1 : 0,
          stdout: String(stdout || ""),
          stderr: String(stderr || ""),
        });
      }
    );
  });
}

export { killChildProcessTree };
