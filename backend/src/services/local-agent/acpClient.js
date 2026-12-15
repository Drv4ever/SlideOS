import { spawn } from "child_process";
import os from "os";
import { Readable, Writable } from "stream";
import {
  client as createAcpClient,
  methods as acpMethods,
  ndJsonStream,
  PROTOCOL_VERSION,
} from "@agentclientprotocol/sdk";
import { clipText } from "./contracts.js";
import { buildAgentChildEnv, killChildProcessTree, resolveAgentExecutable } from "./processUtils.js";

const AUTH_REQUIRED_CODE = -32000;
const DEFAULT_ACP_TIMEOUT_MS = 180_000;

export const SLIDEOS_MCP_TOOLS = Object.freeze([
  "read_deck",
  "inspect_slide",
  "audit_deck",
  "apply_edits",
  "set_speaker_notes",
  "update_theme",
  "refresh_image",
  "attach_image",
]);

/**
 * Map ACP tool titles (`slideos/slideos_apply_edits`, `mcp_slideos_slideos_read_deck`, etc.)
 * strictly to known SlideOS MCP tool names while rejecting shell/filesystem paths.
 */
export function resolveSlideosMcpToolName(title = "") {
  const raw = String(title || "").trim();
  if (!raw) return null;

  for (const suffix of SLIDEOS_MCP_TOOLS) {
    const full = `slideos_${suffix}`;
    const candidates = [
      full,
      `slideos/${full}`,
      `mcp_slideos_${full}`,
      `mcp__slideos__${full}`,
      `slideos_${full}`,
      `Run mcp_slideos_${full}`,
    ];
    if (candidates.some((c) => raw === c || raw.startsWith(`${c} `))) {
      return full;
    }
  }
  return null;
}

/**
 * Format an ACP tool call title into a clean SlideOS step name (`slideos_*` or generic).
 */
export function formatAcpToolName(title = "", kind = "") {
  const matched = resolveSlideosMcpToolName(title);
  if (matched) return matched;
  if (kind === "read") return "file_read";
  if (kind === "edit") return "file_change";
  if (kind === "execute") return "shell";
  return clipText(title || kind || "tool", 48).toLowerCase().replace(/\s+/g, "_");
}

/**
 * Enforce Underleaf's strict permission boundary: allow ONLY SlideOS MCP tools,
 * and reject all shell, file edit, or probe-mode permission prompts.
 */
export function chooseAcpPermissionOutcome(request, denyAll = false) {
  const options = Array.isArray(request?.options) ? request.options : [];
  const title = request?.toolCall?.title || "";
  const allowed = !denyAll && Boolean(resolveSlideosMcpToolName(title));

  if (allowed) {
    const opt =
      options.find((o) => o.kind === "allow_always" || o.kind === "allow_once") ||
      options[0];
    if (opt?.optionId) {
      return { outcome: { outcome: "selected", optionId: opt.optionId } };
    }
  }

  const rejectOpt = options.find(
    (o) => o.kind === "reject_once" || o.kind === "reject_always"
  );
  if (rejectOpt?.optionId) {
    return { outcome: { outcome: "selected", optionId: rejectOpt.optionId } };
  }
  return { outcome: { outcome: "cancelled" } };
}

/**
 * Extract `model` and `effort` select options from an ACP session's `configOptions`.
 */
export function extractAcpConfigSelects(configOptions = []) {
  const found = [];
  const seenKinds = new Set();

  for (const option of configOptions || []) {
    if (!option || option.type !== "select") continue;
    const id = String(option.id || "");
    const category = String(option.category || "");

    let kind = null;
    if (category === "model" || id === "model") {
      kind = "model";
    } else if (
      category === "thought_level" ||
      ["effort", "thought_level", "reasoning_effort", "thinking"].includes(id)
    ) {
      kind = "effort";
    }
    if (!kind || seenKinds.has(kind)) continue;
    seenKinds.add(kind);

    const values = [];
    for (const item of option.options || []) {
      if (item && Array.isArray(item.options)) {
        for (const sub of item.options) {
          values.push({
            id: String(sub.value || ""),
            label: String(sub.name || sub.value || ""),
            description: String(sub.description || ""),
            group: item.name ? String(item.name) : undefined,
          });
        }
      } else if (item && item.value !== undefined) {
        values.push({
          id: String(item.value || ""),
          label: String(item.name || item.value || ""),
          description: String(item.description || ""),
          group: undefined,
        });
      }
    }

    found.push({
      id,
      kind,
      current: String(option.currentValue || ""),
      values,
    });
  }

  return found;
}

/**
 * Inspect a completed ACP tool call payload to catch MCP-level `{ isError: true }`
 * or `{ ok: false }` results even when the transport marked the step `completed`.
 */
export function extractAcpToolFailure(call = {}) {
  if (call.rawOutput?.isError === true) {
    return clipText(call.rawOutput?.error || "Tool returned an error.", 400);
  }
  const contents = Array.isArray(call.content) ? call.content : [];
  for (const entry of contents) {
    const text = entry?.content?.text ?? entry?.text;
    if (typeof text !== "string") continue;
    try {
      const parsed = JSON.parse(text);
      if (parsed?.ok === false) {
        return clipText(parsed.error?.message || parsed.error || "Tool failed.", 400);
      }
    } catch {
      // Non-JSON output is fine
    }
  }
  return null;
}

function summarizeToolAction(rawInput) {
  if (!rawInput || typeof rawInput !== "object") return undefined;
  if (typeof rawInput.reason === "string" && rawInput.reason.trim()) {
    return clipText(rawInput.reason, 120);
  }
  if (Array.isArray(rawInput.operations) && rawInput.operations.length > 0) {
    const first = rawInput.operations[0]?.type;
    return rawInput.operations.length > 1
      ? `${first} (+${rawInput.operations.length - 1})`
      : String(first || "");
  }
  if (typeof rawInput.slideIndex === "number") {
    return `Slide ${rawInput.slideIndex + 1}`;
  }
  if (typeof rawInput.themeId === "string" && rawInput.themeId) {
    return rawInput.themeId;
  }
  return undefined;
}

/**
 * Run or probe an ACP-speaking local agent (`agy acp` / `opencode acp`) using
 * `@agentclientprotocol/sdk`.
 */
export async function runAcpAgent({
  command,
  args = [],
  cwd = os.tmpdir(),
  env = buildAgentChildEnv(),
  agentName = "Antigravity",
  mcpServer = null,
  resume = null,
  prompt = null,
  images = [],
  model = null,
  effort = null,
  denyAll = false,
  timeoutMs = DEFAULT_ACP_TIMEOUT_MS,
  signal = null,
  onEvent = null,
}) {
  if (signal?.aborted) {
    return { ok: false, cancelled: true, signedOut: false, selects: [], text: "" };
  }

  const resolved = await resolveAgentExecutable(command);
  if (!resolved?.found) {
    return {
      ok: false,
      cancelled: false,
      signedOut: false,
      selects: [],
      text: "",
      error: `${agentName} (${command}) was not found on this computer.`,
    };
  }

  const spawnArgs = [...(resolved.prefixArgs || []), "acp", ...args];
  const child = spawn(resolved.execPath, spawnArgs, {
    cwd,
    env,
    shell: false,
    windowsHide: true,
    stdio: ["pipe", "pipe", "pipe"],
  });

  let stderr = "";
  child.stderr?.on("data", (chunk) => {
    stderr += chunk.toString("utf8");
  });

  const stdinWeb = Writable.toWeb(child.stdin);
  const stdoutWeb = Readable.toWeb(child.stdout);
  const stream = ndJsonStream(stdinWeb, stdoutWeb);

  let textBuffer = "";
  let fullAnswer = "";
  let replaying = Boolean(resume);
  const seenTools = new Set();
  const finishedTools = new Set();

  const flushText = () => {
    const trimmed = textBuffer;
    textBuffer = "";
    if (trimmed.trim()) {
      fullAnswer += trimmed;
      onEvent?.({ type: "text", text: trimmed });
    }
  };

  let selects = [];
  let activeSessionId = null;
  let cancelled = false;
  let timedOut = false;

  const acpApp = createAcpClient({ name: "slideos" })
    .onRequest(acpMethods.client.session.requestPermission, async ({ params }) => {
      return chooseAcpPermissionOutcome(params, denyAll);
    })
    .onNotification(acpMethods.client.session.update, ({ params }) => {
      if (replaying) return;
      const update = params?.update;
      if (!update) return;

      if (update.sessionUpdate === "agent_message_chunk" && update.content?.type === "text") {
        textBuffer += update.content.text || "";
      } else if (update.sessionUpdate === "tool_call") {
        flushText();
        const id = String(update.toolCallId || "");
        if (!id) return;
        seenTools.add(id);
        const name = formatAcpToolName(update.title, update.kind);
        const action = summarizeToolAction(update.rawInput);
        onEvent?.({ type: "tool", id, name, ...(action ? { action } : {}) });

        if (update.status === "completed" || update.status === "failed") {
          finishedTools.add(id);
          const failure = extractAcpToolFailure(update);
          const ok = update.status === "completed" && !failure;
          onEvent?.({
            type: "tool-result",
            id,
            ok,
            ...(!ok ? { error: failure || "The tool step failed." } : {}),
          });
        }
      } else if (update.sessionUpdate === "tool_call_update") {
        const id = String(update.toolCallId || "");
        if (!id) return;
        if (!seenTools.has(id) && update.title) {
          flushText();
          seenTools.add(id);
          const name = formatAcpToolName(update.title, update.kind);
          const action = summarizeToolAction(update.rawInput);
          onEvent?.({ type: "tool", id, name, ...(action ? { action } : {}) });
        }
        if (
          (update.status === "completed" || update.status === "failed") &&
          !finishedTools.has(id)
        ) {
          finishedTools.add(id);
          const failure = extractAcpToolFailure(update);
          const ok = update.status === "completed" && !failure;
          onEvent?.({
            type: "tool-result",
            id,
            ok,
            ...(!ok ? { error: failure || "The tool step failed." } : {}),
          });
        }
      }
    });

  const timeoutTimer = setTimeout(() => {
    timedOut = true;
    killChildProcessTree(child);
  }, timeoutMs);

  let abortHandler = null;

  try {
    const result = await acpApp.connectWith(stream, async (agent) => {
      await agent.request(acpMethods.agent.initialize, {
        protocolVersion: PROTOCOL_VERSION,
        clientCapabilities: {},
        clientInfo: { name: "slideos", version: "1.0.0" },
      });

      const mcpServers = mcpServer ? [mcpServer] : [];
      let sessionRes;
      if (resume) {
        sessionRes = await agent.request(acpMethods.agent.session.load, {
          sessionId: resume,
          cwd,
          mcpServers,
        });
        activeSessionId = resume;
        replaying = false;
      } else {
        sessionRes = await agent.request(acpMethods.agent.session.new, {
          cwd,
          mcpServers,
        });
        activeSessionId = sessionRes?.sessionId || null;
        if (activeSessionId && prompt) {
          onEvent?.({ type: "session", id: activeSessionId });
        }
        replaying = false;
      }

      selects = extractAcpConfigSelects(sessionRes?.configOptions || []);

      const applyConfig = async (kind, value) => {
        if (!value || value === "default" || !activeSessionId) return;
        const sel = selects.find((s) => s.kind === kind);
        if (!sel || sel.current === value) return;
        const updated = await agent
          .request(acpMethods.agent.session.setConfigOption, {
            sessionId: activeSessionId,
            configId: sel.id,
            value,
          })
          .catch(() => null);
        if (updated?.configOptions) {
          selects = extractAcpConfigSelects(updated.configOptions);
        }
      };

      await applyConfig("model", model);
      await applyConfig("effort", effort);

      if (!prompt) {
        return { ok: true, cancelled: false, signedOut: false, selects, text: "" };
      }

      abortHandler = () => {
        cancelled = true;
        if (activeSessionId) {
          void agent
            .notify(acpMethods.agent.session.cancel, { sessionId: activeSessionId })
            .catch(() => {});
        }
        setTimeout(() => killChildProcessTree(child), 1500);
      };
      if (signal) {
        if (signal.aborted) abortHandler();
        else signal.addEventListener("abort", abortHandler, { once: true });
      }

      const promptBlocks = [{ type: "text", text: prompt }];
      for (const img of images || []) {
        if (img?.base64Data && img?.mediaType) {
          promptBlocks.push({
            type: "image",
            mimeType: img.mediaType,
            data: img.base64Data,
          });
        }
      }

      const promptRes = await agent.request(acpMethods.agent.session.prompt, {
        sessionId: activeSessionId,
        prompt: promptBlocks,
      });

      flushText();

      if (cancelled || promptRes?.stopReason === "cancelled") {
        return { ok: false, cancelled: true, signedOut: false, selects, text: fullAnswer };
      }
      return { ok: true, cancelled: false, signedOut: false, selects, text: fullAnswer };
    });

    return result;
  } catch (err) {
    flushText();
    if (cancelled || signal?.aborted) {
      return { ok: false, cancelled: true, signedOut: false, selects, text: fullAnswer };
    }
    if (timedOut) {
      return {
        ok: false,
        cancelled: false,
        signedOut: false,
        selects,
        text: fullAnswer,
        error: `${agentName} timed out after ${Math.round(timeoutMs / 1000)}s.`,
      };
    }
    const errCode = err?.code;
    const msg = String(err?.message || stderr || `${agentName} stopped unexpectedly.`);
    const signedOut =
      errCode === AUTH_REQUIRED_CODE ||
      /auth|sign in|login|credential|unauthorized|-32000/i.test(msg);
    return {
      ok: false,
      cancelled: false,
      signedOut,
      selects,
      text: fullAnswer,
      error: signedOut
        ? `${agentName} needs you to sign in first.`
        : clipText(msg, 400),
    };
  } finally {
    clearTimeout(timeoutTimer);
    if (signal && abortHandler) {
      signal.removeEventListener("abort", abortHandler);
    }
    killChildProcessTree(child);
  }
}
