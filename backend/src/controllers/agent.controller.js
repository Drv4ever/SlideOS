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
