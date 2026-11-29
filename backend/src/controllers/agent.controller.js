import { runAgentChat } from "../services/agent/agent.service.js";
import { auditDeckStructure } from "../services/agent/audit.service.js";

/**
 * Handle Agent Chat Conversation & Tool Dispatch
 */
export async function handleAgentChat(req, res) {
  try {
    const { messages, deck, activeIndex = 0, customModelConfig } = req.body;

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
    });

    return res.status(200).json({
      success: true,
      data: agentResult,
    });
  } catch (error) {
    console.error("Agent chat controller error:", error);
    return res.status(500).json({
      success: false,
      error: "Failed to process agent request.",
      details: error.message,
    });
  }
}

/**
 * Stream Agent Chat Response via Server-Sent Events (SSE).
 * Runs the multi-step tool loop internally on the backend and streams
 * only the final polished reply and canvas actions to the client.
 */
export async function handleAgentChatStream(req, res) {
  const { messages, deck, activeIndex = 0, customModelConfig } = req.body;

  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({
      success: false,
      error: "Missing required 'messages' array in request body.",
    });
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  let clientClosed = false;
  res.on("close", () => {
    if (!res.writableEnded) {
      clientClosed = true;
    }
  });

  const sendEvent = (event, payload) => {
    if (clientClosed) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    sendEvent("status", { state: "working" });

    const agentResult = await runAgentChat({
      messages,
      deck: deck || {},
      activeIndex: Number(activeIndex) || 0,
      customModelConfig,
    });

    if (clientClosed) return;

    const replyText = agentResult.reply || "Done!";
    const tokens = replyText.match(/\S+\s*/g) || [replyText];

    for (const token of tokens) {
      if (clientClosed) return;
      sendEvent("chunk", { delta: token });
      await new Promise((resolve) => setTimeout(resolve, 18));
    }

    sendEvent("done", {
      reply: replyText,
      actions: Array.isArray(agentResult.actions) ? agentResult.actions : [],
    });
    res.end();
  } catch (error) {
    console.error("Agent chat stream error:", error);
    sendEvent("error", { error: error.message || "Failed to stream agent response." });
    res.end();
  }
}

/**
 * Handle Deck Auditor & Pitch Doctor Assessment
 */
export async function handleDeckAudit(req, res) {
  try {
    const { deck } = req.body;

    const auditResult = auditDeckStructure(deck || {});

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
