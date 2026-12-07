import { runAgentChat } from "../services/agent/agent.service.js";
import { auditDeckWithAI } from "../services/agent/audit.service.js";

/**
 * Handle Agent Chat Conversation & Tool Dispatch
 */
export async function handleAgentChat(req, res) {
  try {
    const { messages, deck, activeIndex = 0, customModelConfig, chatOptions = {} } = req.body;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        success: false,
        error: "Missing required 'messages' array in request body.",
      });
    }

    const agentResult = await runAgentChat({
      messages,
      deck: deck || {},
      activeIndex: Number(activeIndex) || 0,
      customModelConfig,
      chatOptions,
    });

    return res.status(200).json({
      success: true,
      data: agentResult,
    });
  } catch (error) {
    console.error("Agent chat controller error:", error);
    const status = error.status && error.status >= 400 && error.status < 600 ? error.status : 500;
    return res.status(status).json({
      success: false,
      error: error.message || "Failed to process agent request.",
      code: error.code,
    });
  }
}

/**
 * Shared SSE streaming runner used by both the Express backend and slideos-bridge.
 */
export async function streamAgentChatResponse({
  req,
  res,
  body,
  allowLocalCli = null,
}) {
  const { messages, deck, activeIndex = 0, customModelConfig, chatOptions = {} } = body || {};

  if (!Array.isArray(messages) || messages.length === 0) {
    res.status(400).json({
      success: false,
      error: "Missing required 'messages' array in request body.",
    });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  const abortController = new AbortController();
  let clientClosed = false;

  const handleDisconnect = () => {
    if (!res.writableEnded) {
      clientClosed = true;
      abortController.abort();
    }
  };

  res.on("close", handleDisconnect);

  const sendEvent = (event, payload) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  const startedAt = Date.now();

  try {
    sendEvent("status", { state: "working" });

    const agentResult = await runAgentChat({
      messages,
      deck: deck || {},
      activeIndex: Number(activeIndex) || 0,
      customModelConfig,
      chatOptions,
      signal: abortController.signal,
      allowLocalCli,
      onEvent: (ev) => {
        if (clientClosed) return;
        if (ev.type === "status") sendEvent("status", ev);
        else if (ev.type === "thought") sendEvent("thought", ev);
        else if (ev.type === "tool_start") sendEvent("tool_start", ev);
        else if (ev.type === "tool_result") sendEvent("tool_result", ev);
      },
    });

    if (clientClosed) return;

    const replyText = agentResult.reply || "Done!";
    const tokens = replyText.match(/\S+\s*/g) || [replyText];

    sendEvent("status", {
      state: "streaming_reply",
      provider: agentResult.provider,
      model: agentResult.model,
    });

    for (const token of tokens) {
      if (clientClosed) return;
      sendEvent("chunk", { delta: token });
    }

    const actions = Array.isArray(agentResult.actions) ? agentResult.actions : [];
    const executionMode = chatOptions?.executionMode === "review" ? "review" : "auto";

    if (executionMode === "review" && actions.length > 0) {
      sendEvent("proposal", { actions });
    }

    sendEvent("done", {
      reply: replyText,
      thought: agentResult.thought || "",
      trace: agentResult.trace || [],
      actions: executionMode === "review" ? [] : actions,
      pendingActions: executionMode === "review" ? actions : [],
      executionMode,
      provider: agentResult.provider,
      model: agentResult.model,
      durationMs: Date.now() - startedAt,
    });
    res.end();
  } catch (error) {
    if (clientClosed || error.name === "AbortError") {
      if (!res.writableEnded) res.end();
      return;
    }
    console.error("Agent chat stream error:", error);
    sendEvent("error", {
      error: error.message || "Failed to stream agent response.",
      code: error.code,
    });
    res.end();
  }
}

/**
 * Stream Agent Chat Response via Server-Sent Events (SSE).
 */
export async function handleAgentChatStream(req, res) {
  return streamAgentChatResponse({ req, res, body: req.body });
}

/**
 * Handle Deck Auditor & Pitch Doctor Assessment
 */
export async function handleDeckAudit(req, res) {
  try {
    const { deck, customModelConfig = null, includeAiFixes = false } = req.body || {};

    const auditResult = await auditDeckWithAI({
      deck: deck || {},
      customModelConfig,
      includeAiFixes: Boolean(includeAiFixes),
    });

    return res.status(200).json({
      success: true,
      data: auditResult,
    });
  } catch (error) {
    console.error("Deck audit controller error:", error);
    return res.status(500).json({
      success: false,
      error: "Failed to audit deck.",
      details: error.message,
    });
  }
}
