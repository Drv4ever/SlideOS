import {
  getCustomModelConfig,
  saveCustomModelConfig,
  resolveExecutionTarget,
  fetchTarget,
} from "./providerService";

export { getCustomModelConfig, saveCustomModelConfig };

function sanitizeAgentMessages(messages = []) {
  return (messages || []).map((msg) => {
    const clean = { role: msg.role, content: msg.content || "" };
    if (Array.isArray(msg.attachments) && msg.attachments.length > 0) {
      const valid = msg.attachments
        .map((att) => {
          const dataUrl = att?.dataUrl || att?.thumbDataUrl || "";
          if (!dataUrl) return null;
          return {
            id: att.id,
            name: att.name || "image",
            mimeType: att.mimeType || "image/jpeg",
            dataUrl,
          };
        })
        .filter(Boolean);
      if (valid.length > 0) {
        clean.attachments = valid;
      }
    }
    return clean;
  });
}

/**
 * Send conversation and deck state to the SlideOS Copilot agent
 */
export async function sendAgentMessage({
  messages,
  deck,
  activeIndex = 0,
  chatOptions = {},
}) {
  const customModelConfig = getCustomModelConfig();
  const target = resolveExecutionTarget(customModelConfig);
  const endpoint =
    target.mode === "bridge"
      ? `${target.baseUrl}/v1/agent/chat`
      : `${target.baseUrl}/agent/chat`;

  const response = await fetchTarget(target, endpoint, {
    method: "POST",
    headers: target.headers,
    body: JSON.stringify({
      messages: sanitizeAgentMessages(messages),
      deck: {
        title: deck.title || "My Presentation",
        slides: deck.slides || [],
        theme: deck.theme,
      },
      activeIndex,
      customModelConfig,
      chatOptions,
    }),
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.error || `Agent request failed (${response.status})`);
  }

  const json = await response.json();
  return json.data;
}

/**
 * Stream conversation response from the SlideOS Copilot agent via SSE.
 * Emits real-time status, thought, tool_start, tool_result, chunk, proposal, and done events.
 */
export async function sendAgentMessageStream({
  messages,
  deck,
  activeIndex = 0,
  chatOptions = {},
  signal = null,
  onStatus,
  onThought,
  onToolStart,
  onToolResult,
  onChunk,
  onProposal,
  onDone,
}) {
  const customModelConfig = getCustomModelConfig();
  const target = resolveExecutionTarget(customModelConfig);
  const endpoint =
    target.mode === "bridge"
      ? `${target.baseUrl}/v1/agent/chat/stream`
      : `${target.baseUrl}/agent/chat/stream`;

  const response = await fetchTarget(target, endpoint, {
    method: "POST",
    headers: target.headers,
    ...(signal ? { signal } : {}),
    body: JSON.stringify({
      messages: sanitizeAgentMessages(messages),
      deck: {
        title: deck.title || "My Presentation",
        slides: deck.slides || [],
        theme: deck.theme,
      },
      activeIndex,
      customModelConfig,
      chatOptions,
    }),
  });

  if (!response.ok || !response.body) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.error || `Agent stream failed (${response.status})`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let finalPayload = { reply: "", actions: [], pendingActions: [] };

  const processFrame = (frame) => {
    const lines = frame.split(/\r?\n/);
    let eventName = "message";
    const dataLines = [];

    for (const line of lines) {
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) return;
    const rawData = dataLines.join("\n");
    let parsed;
    try {
      parsed = JSON.parse(rawData);
    } catch {
      return;
    }

    if (eventName === "status") {
      onStatus?.(parsed);
    } else if (eventName === "thought") {
      onThought?.(parsed);
    } else if (eventName === "tool_start") {
      onToolStart?.(parsed);
    } else if (eventName === "tool_result") {
      onToolResult?.(parsed);
    } else if (eventName === "chunk" && parsed.delta) {
      onChunk?.(parsed.delta);
    } else if (eventName === "proposal") {
      onProposal?.(parsed);
    } else if (eventName === "done") {
      finalPayload = parsed;
      onDone?.(parsed);
    } else if (eventName === "error") {
      throw new Error(parsed.error || "Streaming error");
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop() || "";

      for (const frame of frames) {
        if (frame.trim()) processFrame(frame);
      }
    }

    if (buffer.trim()) {
      processFrame(buffer);
    }
  } catch (err) {
    if (err.name === "AbortError") {
      try {
        await reader.cancel();
      } catch {
        // Ignore reader cancel cleanup errors
      }
    }
    throw err;
  }

  return finalPayload;
}

/**
 * Request an autonomous Pitch Doctor assessment of the deck
 */
export async function auditDeckPresentation({ deck, includeAiFixes = false }) {
  const customModelConfig = getCustomModelConfig();
  const target = resolveExecutionTarget(customModelConfig);
  const endpoint =
    target.mode === "bridge"
      ? `${target.baseUrl}/v1/agent/audit`
      : `${target.baseUrl}/agent/audit`;

  const response = await fetchTarget(target, endpoint, {
    method: "POST",
    headers: target.headers,
    body: JSON.stringify({
      deck: {
        title: deck.title || "My Presentation",
        slides: deck.slides || [],
        theme: deck.theme,
      },
      customModelConfig,
      includeAiFixes,
    }),
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.error || `Audit request failed (${response.status})`);
  }

  const json = await response.json();
  return json.data;
}
