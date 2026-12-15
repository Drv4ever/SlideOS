import fs from "fs";
import os from "os";
import path from "path";
import { isLocalCliExecutionAllowed } from "../llm/providerDiscovery.service.js";
import {
  LOCAL_AGENT_COMMANDS,
  LOCAL_AGENT_NAMES,
  usesAcpProtocol,
} from "./contracts.js";
import { runAcpAgent } from "./acpClient.js";
import { runCliAgent } from "./cliAgentRunner.js";
import { discoverAllLocalAgents, forgetAgentStatus } from "./modelsDiscovery.js";
import { buildLocalAgentPrompt } from "./promptBuilder.js";
import { sharedSessionHub } from "./sessionRegistry.js";
import { runAgentSetup } from "./setupRunner.js";

function resolveDefaultMcpServerPath() {
  const candidates = [
    typeof __dirname !== "undefined" ? path.resolve(__dirname, "../../mcp/slideosMcpServer.js") : null,
    path.resolve(process.cwd(), "src/mcp/slideosMcpServer.js"),
    path.resolve(process.cwd(), "backend/src/mcp/slideosMcpServer.js"),
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || candidates[0];
}

const MCP_SERVER_PATH = resolveDefaultMcpServerPath();

function parseAttachmentImages(attachments = []) {
  const images = [];
  for (const att of attachments || []) {
    const src = att?.dataUrl || att?.thumbDataUrl || "";
    const match = src.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!match) continue;
    let mediaType = match[1].toLowerCase();
    if (mediaType === "image/jpg") mediaType = "image/jpeg";
    images.push({
      id: att.id,
      name: att.name,
      mediaType,
      base64Data: match[2].replace(/\s+/g, ""),
    });
  }
  return images;
}

/**
 * Unified local-agent host managing discovery, streaming runs, cancellation,
 * and self-service install/login flows across `claude`, `codex`, `antigravity`,
 * and `opencode`.
 */
export class LocalAgentHost {
  constructor({ mcpServerPath = MCP_SERVER_PATH, sessionHub = sharedSessionHub } = {}) {
    this.mcpServerPath = mcpServerPath;
    this.sessionHub = sessionHub;
    this.activeRuns = new Map();
    this.activeSetups = new Map();
  }

  isEnabled(allowLocalCli = null) {
    return isLocalCliExecutionAllowed(allowLocalCli);
  }

  async list({ force = false, allowLocalCli = null } = {}) {
    if (!this.isEnabled(allowLocalCli)) {
      return { enabled: false, agents: [] };
    }
    const agents = await discoverAllLocalAgents({ force });
    return { enabled: true, agents };
  }

  async run({ request, allowLocalCli = null, signal = null, onEvent = null }) {
    if (!this.isEnabled(allowLocalCli)) {
      const err = new Error(
        "Local agents cannot run on a remote backend. Start slideos-bridge on your PC."
      );
      err.status = 403;
      err.code = "BRIDGE_REQUIRED";
      throw err;
    }

    const {
      agent,
      sessionId,
      prompt,
      model,
      effort,
      resume,
      deck = {},
      selection = null,
      attachments = [],
      chatOptions = {},
    } = request;

    const existing = this.activeRuns.get(sessionId);
    if (existing) {
      existing.abort();
      this.activeRuns.delete(sessionId);
    }

    const runController = new AbortController();
    this.activeRuns.set(sessionId, runController);

    const onExternalAbort = () => runController.abort();
    if (signal) {
      if (signal.aborted) runController.abort();
      else signal.addEventListener("abort", onExternalAbort, { once: true });
    }

    let finished = false;
    const emit = (ev) => {
      if (finished && ev.type === "done") return;
      if (ev.type === "done") finished = true;
      onEvent?.(ev);
    };

    const sessionHandle = await this.sessionHub.createSession({
      deck,
      activeIndex: deck?.activeIndex || 0,
      attachments,
      chatOptions,
      onSlideOps: (ops) => emit({ type: "slide-ops", ops }),
    });

    const fullPrompt = buildLocalAgentPrompt({
      prompt,
      deck,
      activeIndex: deck?.activeIndex || 0,
      selection,
      attachments,
      chatOptions,
      resumed: Boolean(resume),
    });

    try {
      const useAcp = usesAcpProtocol(agent) && !(agent === "opencode" && process.platform === "win32");
      if (useAcp) {
        const res = await runAcpAgent({
          command: LOCAL_AGENT_COMMANDS[agent],
          cwd: os.tmpdir(),
          agentName: LOCAL_AGENT_NAMES[agent],
          mcpServer: {
            name: "slideos",
            command: process.execPath,
            args: [this.mcpServerPath],
            env: [
              { name: "SLIDEOS_SESSION_URL", value: sessionHandle.url },
              { name: "SLIDEOS_SESSION_TOKEN", value: sessionHandle.token },
            ],
          },
          resume: resume || null,
          prompt: fullPrompt,
          images: parseAttachmentImages(attachments),
          model: model || null,
          effort: effort || null,
          denyAll: false,
          signal: runController.signal,
          onEvent: emit,
        });

        if (res.ok) {
          emit({ type: "done", ok: true });
        } else if (res.cancelled) {
          emit({ type: "done", ok: false, cancelled: true });
        } else {
          emit({
            type: "done",
            ok: false,
            error: res.error || `${LOCAL_AGENT_NAMES[agent]} stopped with an error.`,
          });
        }
        return;
      }

      await runCliAgent({
        agent,
        command: LOCAL_AGENT_COMMANDS[agent],
        mcpServerPath: this.mcpServerPath,
        sessionUrl: sessionHandle.url,
        sessionToken: sessionHandle.token,
        prompt: fullPrompt,
        model: model || null,
        effort: effort || null,
        resume: resume || null,
        attachments,
        signal: runController.signal,
        onEvent: emit,
      });
    } finally {
      sessionHandle.dispose();
      if (this.activeRuns.get(sessionId) === runController) {
        this.activeRuns.delete(sessionId);
      }
      if (signal) {
        signal.removeEventListener("abort", onExternalAbort);
      }
    }
  }

  cancelRun(sessionId) {
    const controller = this.activeRuns.get(sessionId);
    if (!controller) return false;
    controller.abort();
    this.activeRuns.delete(sessionId);
    return true;
  }

  async setup({ agent, action, allowLocalCli = null, signal = null, onEvent = null }) {
    if (!this.isEnabled(allowLocalCli)) {
      const err = new Error(
        "Local agent setup cannot run on a remote server. Start slideos-bridge on your PC."
      );
      err.status = 403;
      err.code = "BRIDGE_REQUIRED";
      throw err;
    }

    const existing = this.activeSetups.get(agent);
    if (existing) {
      existing.abort();
      this.activeSetups.delete(agent);
    }

    const setupController = new AbortController();
    this.activeSetups.set(agent, setupController);

    const onExternalAbort = () => setupController.abort();
    if (signal) {
      if (signal.aborted) setupController.abort();
      else signal.addEventListener("abort", onExternalAbort, { once: true });
    }

    try {
      await runAgentSetup({
        agent,
        action,
        signal: setupController.signal,
        onEvent,
      });
    } finally {
      if (this.activeSetups.get(agent) === setupController) {
        this.activeSetups.delete(agent);
      }
      if (signal) {
        signal.removeEventListener("abort", onExternalAbort);
      }
    }
  }

  cancelSetup(agent) {
    const controller = this.activeSetups.get(agent);
    if (!controller) return false;
    controller.abort();
    this.activeSetups.delete(agent);
    return true;
  }

  forgetStatus() {
    forgetAgentStatus();
  }
}

export const sharedLocalAgentHost = new LocalAgentHost();
