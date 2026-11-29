const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";
const AGENT_URL = `${API_BASE_URL}/agent`;
const MODEL_CONFIG_KEY = "slideos_custom_model_config";

const getHeaders = () => {
  const token = localStorage.getItem("token");
  const headers = { "Content-Type": "application/json" };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
};

export function getCustomModelConfig() {
  try {
    const raw = localStorage.getItem(MODEL_CONFIG_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

export function saveCustomModelConfig(config) {
  try {
    if (!config) {
      localStorage.removeItem(MODEL_CONFIG_KEY);
    } else {
      localStorage.setItem(MODEL_CONFIG_KEY, JSON.stringify(config));
    }
  } catch (e) {
    console.error("Failed to save custom model config:", e);
  }
}

/**
 * Send conversation and deck state to the SlideOS Copilot agent
 */
export async function sendAgentMessage({
  messages,
  deck,
  activeIndex = 0,
}) {
  const customModelConfig = getCustomModelConfig();

  const response = await fetch(`${AGENT_URL}/chat`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({
      messages,
      deck: {
        title: deck.title || "My Presentation",
        slides: deck.slides || [],
        theme: deck.theme,
      },
      activeIndex,
      customModelConfig,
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
 * Internal multi-step tool execution stays hidden on the backend;
 * only the final reply chunks and canvas actions are streamed to the UI.
 */
export async function sendAgentMessageStream({
  messages,
  deck,
  activeIndex = 0,
  onChunk,
  onDone,
}) {
  const customModelConfig = getCustomModelConfig();

  const response = await fetch(`${AGENT_URL}/chat/stream`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({
      messages,
      deck: {
        title: deck.title || "My Presentation",
        slides: deck.slides || [],
        theme: deck.theme,
      },
      activeIndex,
      customModelConfig,
    }),
  });

  if (!response.ok || !response.body) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.error || `Agent stream failed (${response.status})`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let finalPayload = { reply: "", actions: [] };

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

    if (eventName === "chunk" && parsed.delta) {
      onChunk?.(parsed.delta);
    } else if (eventName === "done") {
      finalPayload = parsed;
      onDone?.(parsed);
    } else if (eventName === "error") {
      throw new Error(parsed.error || "Streaming error");
    }
  };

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

  return finalPayload;
}

/**
 * Request an autonomous Pitch Doctor assessment of the deck
 */
export async function auditDeckPresentation({ deck }) {
  const response = await fetch(`${AGENT_URL}/audit`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({
      deck: {
        title: deck.title || "My Presentation",
        slides: deck.slides || [],
        theme: deck.theme,
      },
    }),
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.error || `Audit request failed (${response.status})`);
  }

  const json = await response.json();
  return json.data;
}
