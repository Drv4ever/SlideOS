import { spawn } from "child_process";
import crypto from "crypto";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { clipText } from "./contracts.js";
import { buildAgentChildEnv, killChildProcessTree, resolveAgentExecutable } from "./processUtils.js";

const DEFAULT_CLI_TIMEOUT_MS = 180_000;
const ERROR_TEXT_MAX = 500;
const ACTION_TEXT_MAX = 120;

function tomlString(value) {
  return JSON.stringify(String(value ?? ""));
}

function summarizeCliToolAction(input) {
  if (!input || typeof input !== "object") return undefined;
  if (typeof input.reason === "string" && input.reason.trim()) {
    return clipText(input.reason, ACTION_TEXT_MAX);
  }
  if (Array.isArray(input.operations) && input.operations.length > 0) {
    const first = input.operations[0]?.type;
    return input.operations.length > 1
      ? `${first} (+${input.operations.length - 1})`
      : String(first || "");
  }
  if (typeof input.slideIndex === "number") {
    return `Slide ${input.slideIndex + 1}`;
  }
  if (typeof input.action === "string" && input.action.trim()) {
    return clipText(input.action, ACTION_TEXT_MAX);
  }
  return undefined;
}

/**
 * Build Underleaf-parity CLI flags for Claude (`stream-json` + `--strict-mcp-config` + `--resume`).
 */
export function buildClaudeAgentArgs({
  mcpServerPath,
  sessionUrl,
  sessionToken,
  model = null,
  effort = null,
  resume = null,
  hasImages = false,
}) {
  const mcpConfig = JSON.stringify({
    mcpServers: {
      slideos: {
        type: "stdio",
        command: process.execPath,
        args: [mcpServerPath],
        env: {
          SLIDEOS_SESSION_URL: sessionUrl,
          SLIDEOS_SESSION_TOKEN: sessionToken,
        },
      },
    },
  });

  const args = [
    "-p",
    "--output-format",
    "stream-json",
    "--verbose",
    "--mcp-config",
    mcpConfig,
    "--strict-mcp-config",
    "--tools",
    "",
    "--allowedTools",
    "mcp__slideos",
  ];

  if (hasImages) {
    args.push("--input-format", "stream-json");
  }
  if (model && model !== "default") {
    args.push("--model", model);
  }
  if (effort && effort !== "default") {
    args.push("--effort", effort);
  }
  if (resume) {
    args.push("--resume", resume);
  }
  return args;
}

/**
 * Build Underleaf-parity CLI flags for Codex (`exec [resume] --json`, `sandbox_mode="read-only"`,
 * pre-approved `mcp_servers.slideos`, prompt via stdin `-`).
 */
export function buildCodexAgentArgs({
  mcpServerPath,
  sessionUrl,
  sessionToken,
  model = null,
  effort = null,
  resume = null,
  imagePaths = [],
}) {
  const args = ["exec"];
  if (resume) {
    args.push("resume");
  }
  args.push(
    "--json",
    "--skip-git-repo-check",
    "-c",
    `sandbox_mode=${tomlString("read-only")}`,
    "-c",
    `mcp_servers.slideos.command=${tomlString(process.execPath)}`,
    "-c",
    `mcp_servers.slideos.args=[${tomlString(mcpServerPath)}]`,
    "-c",
    `mcp_servers.slideos.env.SLIDEOS_SESSION_URL=${tomlString(sessionUrl)}`,
    "-c",
    `mcp_servers.slideos.env.SLIDEOS_SESSION_TOKEN=${tomlString(sessionToken)}`,
    "-c",
    `mcp_servers.slideos.default_tools_approval_mode=${tomlString("approve")}`
  );

  if (model && model !== "default") {
    args.push("-c", `model=${tomlString(model)}`);
  }
  if (effort && effort !== "default") {
    args.push("-c", `model_reasoning_effort=${tomlString(effort)}`);
  }
  for (const imgPath of imagePaths || []) {
    args.push("-i", imgPath);
  }
  if (resume) {
    args.push(resume);
  }
  args.push("-");
  return args;
}

/**
 * Build OpenCode CLI args (`opencode run --pure --format json`) and strict MCP-only config
 * used on Windows where `opencode acp` `session/new` stalls.
 */
export function buildOpencodeConfigContent({
  mcpServerPath,
  sessionUrl,
  sessionToken,
}) {
  return JSON.stringify({
    $schema: "https://opencode.ai/config.json",
    permission: {
      edit: "deny",
      bash: "deny",
      webfetch: "deny",
    },
    mcp: {
      slideos: {
        type: "local",
        enabled: true,
        command: [process.execPath, mcpServerPath],
        environment: {
          SLIDEOS_SESSION_URL: sessionUrl,
          SLIDEOS_SESSION_TOKEN: sessionToken,
        },
      },
    },
  });
}

export function buildOpencodeAgentArgs({
  model = null,
  effort = null,
  resume = null,
  imagePaths = [],
  promptText = "",
  promptFilePath = null,
}) {
  const args = ["run", "--pure", "--print-logs", "--log-level", "ERROR", "--format", "json"];
  if (resume) {
    args.push("--session", resume);
  }
  if (model && model !== "default") {
    args.push("--model", model);
  }
  if (effort && effort !== "default") {
    args.push("--variant", effort);
  }
  for (const imgPath of imagePaths || []) {
    args.push("-f", imgPath);
  }
  if (promptFilePath) {
    args.push("-f", promptFilePath, "Follow every instruction in the attached prompt file literally.");
  } else {
    args.push(promptText);
  }
  return args;
}

/**
 * Translate one NDJSON line from `opencode run --format json` into `LocalAgentEvent`s.
 */
export function parseOpencodeEventLine(line, state = {}) {
  let ev;
  try {
    ev = JSON.parse(line);
  } catch {
    return [];
  }
  if (!ev || typeof ev !== "object") return [];

  const out = [];
  if (!state.sessionEmitted && typeof ev.sessionID === "string" && ev.sessionID) {
    state.sessionEmitted = true;
    out.push({ type: "session", id: ev.sessionID });
  }

  if (ev.type === "error") {
    const msg =
      ev.error?.data?.message ||
      ev.error?.message ||
      ev.message ||
      "OpenCode stopped with an error.";
    out.push({ type: "done", ok: false, error: clipText(String(msg), ERROR_TEXT_MAX) });
    return out;
  }

  const part = ev.part;
  if (ev.type === "text" && typeof part?.text === "string" && part.text.trim()) {
    out.push({ type: "text", text: part.text });
  } else if (ev.type === "tool_use" && part && typeof part === "object") {
    const id = String(part.callID || part.id || "");
    const rawTool = String(part.tool || "");
    const cleanName = rawTool
      .replace(/^mcp__slideos__/, "")
      .replace(/^slideos_(?=slideos_)/, "");
    const toolState = part.state || {};
    if (id && cleanName) {
      if (!state.seenTools?.has(id)) {
        state.seenTools?.add(id);
        const action = summarizeCliToolAction(toolState.input);
        out.push({ type: "tool", id, name: cleanName, ...(action ? { action } : {}) });
      }
      if (toolState.status === "completed" || toolState.status === "error") {
        const ok = toolState.status === "completed";
        out.push({
          type: "tool-result",
          id,
          ok,
          ...(!ok
            ? { error: clipText(String(toolState.error || "The tool call failed."), ERROR_TEXT_MAX) }
            : {}),
        });
      }
    }
  } else if (ev.type === "step_finish" && ev.part?.reason === "stop") {
    out.push({ type: "done", ok: true });
  }

  return out;
}

function extractResultText(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    const joined = content
      .map((part) => (typeof part?.text === "string" ? part.text : ""))
      .join("\n")
      .trim();
    return joined || "The tool call failed.";
  }
  return "The tool call failed.";
}

/**
 * Translate one NDJSON line from Claude `stream-json` into editor `LocalAgentEvent`s.
 */
export function parseClaudeEventLine(line) {
  let ev;
  try {
    ev = JSON.parse(line);
  } catch {
    return [];
  }
  if (!ev || typeof ev !== "object") return [];

  if (ev.type === "system" && ev.subtype === "init" && typeof ev.session_id === "string") {
    return [{ type: "session", id: ev.session_id }];
  }

  if (ev.type === "result") {
    if (ev.is_error !== true) {
      return [{ type: "done", ok: true }];
    }
    const detail =
      (typeof ev.result === "string" && ev.result.trim()) ||
      (Array.isArray(ev.errors) && ev.errors.find((x) => typeof x === "string")) ||
      `Claude stopped (${ev.subtype || "error"}).`;
    return [{ type: "done", ok: false, error: clipText(detail, ERROR_TEXT_MAX) }];
  }

  if (ev.type !== "assistant" && ev.type !== "user") {
    return [];
  }

  const content = Array.isArray(ev.message?.content) ? ev.message.content : [];
  const out = [];
  for (const block of content) {
    if (!block || typeof block !== "object") continue;
    if (ev.type === "assistant" && block.type === "text" && typeof block.text === "string" && block.text.trim()) {
      out.push({ type: "text", text: block.text });
    } else if (ev.type === "assistant" && block.type === "tool_use" && block.id && block.name) {
      const cleanName = String(block.name).replace(/^mcp__slideos__/, "");
      const action = summarizeCliToolAction(block.input);
      out.push({ type: "tool", id: String(block.id), name: cleanName, ...(action ? { action } : {}) });
    } else if (ev.type === "user" && block.type === "tool_result" && block.tool_use_id) {
      const ok = block.is_error !== true;
      out.push({
        type: "tool-result",
        id: String(block.tool_use_id),
        ok,
        ...(!ok ? { error: clipText(extractResultText(block.content), ERROR_TEXT_MAX) } : {}),
      });
    }
  }
  return out;
}

/**
 * Translate one NDJSON line from `codex exec --json` into `LocalAgentEvent`s.
 */
export function parseCodexEventLine(line) {
  let ev;
  try {
    ev = JSON.parse(line);
  } catch {
    return [];
  }
  if (!ev || typeof ev !== "object") return [];

  if (ev.type === "thread.started" && typeof ev.thread_id === "string") {
    return [{ type: "session", id: ev.thread_id }];
  }
  if (ev.type === "turn.completed") {
    return [{ type: "done", ok: true }];
  }
  if (ev.type === "turn.failed") {
    const message = ev.error?.message || "Codex stopped with an error.";
    return [{ type: "done", ok: false, error: clipText(message, ERROR_TEXT_MAX) }];
  }

  if (ev.type !== "item.started" && ev.type !== "item.completed") {
    return [];
  }
  const item = ev.item;
  if (!item || typeof item !== "object" || !item.id) return [];

  if (item.type === "agent_message") {
    if (ev.type === "item.completed" && typeof item.text === "string" && item.text.trim()) {
      return [{ type: "text", text: item.text }];
    }
    return [];
  }

  let name = null;
  let action = null;
  if (item.type === "mcp_tool_call" && item.tool) {
    name = String(item.tool).replace(/^mcp__slideos__/, "");
    action = summarizeCliToolAction(item.arguments);
  } else if (item.type === "command_execution") {
    name = "shell";
    action = item.command ? clipText(item.command, ACTION_TEXT_MAX) : null;
  } else if (item.type === "web_search") {
    name = "web_search";
    action = item.query ? clipText(item.query, ACTION_TEXT_MAX) : null;
  } else if (item.type === "file_change") {
    name = "file_change";
  }

  if (!name) return [];

  if (ev.type === "item.started") {
    return [{ type: "tool", id: String(item.id), name, ...(action ? { action } : {}) }];
  }

  const errMsg = item.error?.message;
  const ok =
    item.status !== "failed" &&
    !errMsg &&
    (item.exit_code === undefined || item.exit_code === 0);

  return [
    {
      type: "tool-result",
      id: String(item.id),
      ok,
      ...(!ok ? { error: clipText(errMsg || "The step failed.", ERROR_TEXT_MAX) } : {}),
    },
  ];
}

async function writeAttachmentImages(tempDir, attachments = []) {
  const written = [];
  for (let i = 0; i < attachments.length; i += 1) {
    const att = attachments[i];
    const src = att?.dataUrl || att?.thumbDataUrl || "";
    const match = src.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!match) continue;
    let mediaType = match[1].toLowerCase();
    if (mediaType === "image/jpg") mediaType = "image/jpeg";
    const ext = mediaType.split("/")[1]?.replace("jpeg", "jpg") || "png";
    const base64Data = match[2].replace(/\s+/g, "");
    const filePath = path.join(tempDir, `attach-${i}.${ext}`);
    await fs.writeFile(filePath, Buffer.from(base64Data, "base64"));
    written.push({ ...att, mediaType, base64Data, filePath });
  }
  return written;
}

/**
 * Execute `claude` or `codex` as a streaming local agent backed by `slideos-mcp`.
 */
export async function runCliAgent({
  agent,
  command,
  mcpServerPath,
  sessionUrl,
  sessionToken,
  prompt,
  model = null,
  effort = null,
  resume = null,
  attachments = [],
  timeoutMs = DEFAULT_CLI_TIMEOUT_MS,
  signal = null,
  onEvent = null,
}) {
  if (signal?.aborted) {
    onEvent?.({ type: "done", ok: false, cancelled: true });
    return;
  }

  const resolved = await resolveAgentExecutable(command);
  if (!resolved?.found) {
    onEvent?.({
      type: "done",
      ok: false,
      error: `${agent === "claude" ? "Claude" : "Codex"} (${command}) was not found on this computer.`,
    });
    return;
  }

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), `slideos-${agent}-${crypto.randomBytes(4).toString("hex")}-`));

  try {
    const writtenImages = await writeAttachmentImages(tempDir, attachments);
    const hasImages = writtenImages.length > 0;

    let promptFilePath = null;
    if (agent === "opencode" && prompt.length > 12_000) {
      promptFilePath = path.join(tempDir, "prompt.txt");
      await fs.writeFile(promptFilePath, prompt, "utf8");
    }

    const args =
      agent === "claude"
        ? buildClaudeAgentArgs({
            mcpServerPath,
            sessionUrl,
            sessionToken,
            model,
            effort,
            resume,
            hasImages,
          })
        : agent === "opencode"
          ? buildOpencodeAgentArgs({
              model,
              effort,
              resume,
              imagePaths: writtenImages.map((w) => w.filePath),
              promptText: prompt,
              promptFilePath,
            })
          : buildCodexAgentArgs({
              mcpServerPath,
              sessionUrl,
              sessionToken,
              model,
              effort,
              resume,
              imagePaths: writtenImages.map((w) => w.filePath),
            });

    const stdinPayload =
      agent === "opencode"
        ? null
        : agent === "claude" && hasImages
          ? JSON.stringify({
              type: "user",
              message: {
                role: "user",
                content: [
                  ...writtenImages.map((img) => ({
                    type: "image",
                    source: {
                      type: "base64",
                      media_type: img.mediaType,
                      data: img.base64Data,
                    },
                  })),
                  { type: "text", text: prompt },
                ],
              },
            })
          : prompt;

    const childEnv =
      agent === "opencode"
        ? {
            ...buildAgentChildEnv(),
            OPENCODE_CONFIG_CONTENT: buildOpencodeConfigContent({
              mcpServerPath,
              sessionUrl,
              sessionToken,
            }),
          }
        : buildAgentChildEnv();

    await new Promise((resolve) => {
      const child = spawn(resolved.execPath, [...(resolved.prefixArgs || []), ...args], {
        cwd: tempDir,
        env: childEnv,
        shell: false,
        windowsHide: true,
        stdio: [stdinPayload === null ? "ignore" : "pipe", "pipe", "pipe"],
      });

      let lineBuffer = "";
      let stderr = "";
      let emittedDone = false;
      let cancelled = false;

      const emit = (ev) => {
        if (emittedDone) return;
        if (ev.type === "done") emittedDone = true;
        onEvent?.(ev);
      };

      const finish = (fallbackDone) => {
        clearTimeout(timer);
        if (signal && onAbort) {
          signal.removeEventListener("abort", onAbort);
        }
        if (!emittedDone && fallbackDone) {
          emit(fallbackDone);
        }
        resolve();
      };

      const onAbort = () => {
        cancelled = true;
        killChildProcessTree(child);
        finish({ type: "done", ok: false, cancelled: true });
      };

      if (signal) {
        if (signal.aborted) {
          onAbort();
          return;
        }
        signal.addEventListener("abort", onAbort, { once: true });
      }

      const agentDisplay = agent === "claude" ? "Claude" : agent === "opencode" ? "OpenCode" : "Codex";
      const opencodeState = { sessionEmitted: false, seenTools: new Set() };

      const timer = setTimeout(() => {
        killChildProcessTree(child);
        finish({
          type: "done",
          ok: false,
          error: `${agentDisplay} timed out after ${Math.round(timeoutMs / 1000)}s.`,
        });
      }, timeoutMs);

      const processLine = (line) => {
        const events =
          agent === "claude"
            ? parseClaudeEventLine(line)
            : agent === "opencode"
              ? parseOpencodeEventLine(line, opencodeState)
              : parseCodexEventLine(line);
        for (const ev of events) {
          emit(ev);
        }
      };

      child.stdout?.on("data", (chunk) => {
        lineBuffer += chunk.toString("utf8");
        const lines = lineBuffer.split(/\r?\n/);
        lineBuffer = lines.pop() || "";
        for (const line of lines) {
          if (line.trim()) processLine(line.trim());
        }
      });

      child.stderr?.on("data", (chunk) => {
        stderr += chunk.toString("utf8");
      });

      child.on("error", (err) => {
        finish({
          type: "done",
          ok: false,
          error: `Failed to start ${command}: ${err.message}`,
        });
      });

      child.on("close", (code) => {
        if (lineBuffer.trim()) {
          processLine(lineBuffer.trim());
        }
        if (cancelled) {
          return finish({ type: "done", ok: false, cancelled: true });
        }
        if (code === 0) {
          return finish({ type: "done", ok: true });
        }
        const detail = stderr
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .pop();
        return finish({
          type: "done",
          ok: false,
          error: clipText(detail || `${command} exited with status ${code ?? "unknown"}.`, ERROR_TEXT_MAX),
        });
      });

      if (stdinPayload !== null) {
        child.stdin?.write(stdinPayload);
        child.stdin?.end();
      }
    });
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}
