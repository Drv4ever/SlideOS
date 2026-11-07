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
