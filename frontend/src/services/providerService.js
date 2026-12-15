const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";
const MODEL_CONFIG_KEY = "slideos_custom_model_config";
const BRIDGE_CONFIG_KEY = "slideos_bridge_config";
const DEFAULT_BRIDGE_URL = "http://127.0.0.1:11435";

export const PC_CLI_PROVIDERS = new Set(["antigravity-cli", "codex-cli", "claude-cli", "opencode-cli"]);
export const LOCAL_PROVIDERS = new Set(["antigravity-cli", "codex-cli", "claude-cli", "opencode-cli", "ollama"]);

export const PROVIDER_META = {
  "antigravity-cli": {
    label: "Antigravity CLI",
    shortLabel: "Antigravity",
    badge: "PC Account",
    loginCommand: "agy",
    defaultModel: "default",
    models: [
      "default",
      "gemini-4-hydrogen-high",
      "gemini-4-hydrogen-xhigh",
      "gemini-4-hydrogen-medium",
      "gemini-4-hydrogen-low",
    ],
  },
  "codex-cli": {
    label: "OpenAI Codex CLI",
    shortLabel: "Codex",
    badge: "PC Account",
    loginCommand: "codex login",
    defaultModel: "default",
    models: ["default", "gpt-6-luna", "gpt-5.6-luna", "gpt-5.6-terra"],
  },
  "claude-cli": {
    label: "Claude Code CLI",
    shortLabel: "Claude CLI",
    badge: "PC Account",
    loginCommand: "claude auth login",
    defaultModel: "default",
    models: ["default", "sonnet", "opus", "haiku"],
  },
  "opencode-cli": {
    label: "OpenCode CLI",
    shortLabel: "OpenCode",
    badge: "PC Account",
    loginCommand: "opencode auth",
    defaultModel: "default",
    models: [
      "default",
      "opencode/big-pickle",
      "opencode/deepseek-v4.1-flash-free",
      "opencode/hy4-flash-free",
    ],
  },
  ollama: {
    label: "Ollama",
    shortLabel: "Ollama",
    badge: "Local",
    loginCommand: "ollama serve",
    defaultModel: "llama3:latest",
    baseUrl: "http://127.0.0.1:11434/v1",
    models: ["llama3:latest"],
  },
  groq: {
    label: "Groq Free",
    shortLabel: "Groq Free",
    badge: "$0 Free",
    defaultModel: "openai/gpt-oss-120b",
    baseUrl: "https://api.groq.com/openai/v1",
    models: ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "llama-3.3-70b-versatile"],
  },
  gemini: {
    label: "Google Gemini",
    shortLabel: "Gemini",
    badge: "AI Studio",
    defaultModel: "gemini-2.5-flash",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    models: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"],
  },
  openai: {
    label: "OpenAI / GPT",
    shortLabel: "GPT / OpenAI",
    badge: "BYOK",
    defaultModel: "gpt-4o-mini",
    baseUrl: "https://api.openai.com/v1",
    models: ["gpt-4.1", "gpt-4o", "gpt-4o-mini", "o4-mini"],
  },
  anthropic: {
    label: "Anthropic Claude",
    shortLabel: "Claude API",
    badge: "BYOK",
    defaultModel: "claude-sonnet-4-20250514",
    baseUrl: "https://api.anthropic.com/v1",
    models: ["claude-sonnet-4-20250514", "claude-3-7-sonnet-latest", "claude-3-5-haiku-latest"],
  },
  custom: {
    label: "Custom / OpenRouter",
    shortLabel: "Custom",
    badge: "OpenAI-Compat",
    defaultModel: "",
    baseUrl: "",
    models: [],
  },
};

export function getCustomModelConfig() {
  try {
    const raw = localStorage.getItem(MODEL_CONFIG_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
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
    window.dispatchEvent(new CustomEvent("slideos-model-config-changed", { detail: config || null }));
  } catch (e) {
    console.error("Failed to save custom model config:", e);
  }
}

export function getBridgeConfig() {
  try {
    const raw = localStorage.getItem(BRIDGE_CONFIG_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      url: String(parsed?.url || DEFAULT_BRIDGE_URL).replace(/\/+$/, ""),
      token: String(parsed?.token || "").trim(),
    };
  } catch {
    return { url: DEFAULT_BRIDGE_URL, token: "" };
  }
}

export function saveBridgeConfig(config) {
  try {
    const next = {
      url: String(config?.url || DEFAULT_BRIDGE_URL).replace(/\/+$/, ""),
      token: String(config?.token || "").trim(),
    };
    localStorage.setItem(BRIDGE_CONFIG_KEY, JSON.stringify(next));
    return next;
  } catch (e) {
    console.error("Failed to save bridge config:", e);
    return { url: DEFAULT_BRIDGE_URL, token: "" };
  }
}

export function getAuthHeaders() {
  const token = localStorage.getItem("token");
  const headers = { "Content-Type": "application/json" };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

export function getBridgeHeaders(bridgeConfig = getBridgeConfig()) {
  const headers = { "Content-Type": "application/json" };
  if (bridgeConfig?.token) {
    headers["X-SlideOS-Bridge-Token"] = bridgeConfig.token;
  }
  return headers;
}

export function isLocalUrl(url = "") {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(String(url).trim());
}

export function isLocalApiBase() {
  return isLocalUrl(API_BASE_URL);
}

export function isLocalProviderConfig(config) {
  if (!config) return false;
  if (LOCAL_PROVIDERS.has(config.provider)) return true;
  return Boolean(config.baseUrl && isLocalUrl(config.baseUrl));
}

export function formatActiveEngineLabel(config = getCustomModelConfig()) {
  if (!config || !config.provider) {
    return { label: "Groq Free", model: "gpt-oss-120b", isLocal: false };
  }
  const meta = PROVIDER_META[config.provider] || PROVIDER_META.custom;
  const modelName =
    config.model && config.model !== "default"
      ? config.model.split("/").pop()
      : meta.defaultModel || "Auto";
  return {
    label: meta.shortLabel,
    model: modelName,
    isLocal: isLocalProviderConfig(config),
  };
}

export function resolveExecutionTarget(config = getCustomModelConfig()) {
  const shouldUseBridge =
    Boolean(config?.useBridge) ||
    (isLocalProviderConfig(config) && !isLocalApiBase());

  if (shouldUseBridge) {
    const bridge = getBridgeConfig();
    return {
      mode: "bridge",
      baseUrl: bridge.url,
      headers: getBridgeHeaders(bridge),
      bridge,
    };
  }

  return {
    mode: "backend",
    baseUrl: API_BASE_URL,
    headers: getAuthHeaders(),
  };
}

export async function probeBridgeHealth(bridgeUrl = getBridgeConfig().url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1200);
  try {
    const res = await fetch(`${String(bridgeUrl).replace(/\/+$/, "")}/health`, {
      signal: controller.signal,
    });
    if (!res.ok) return { online: false, requiresToken: false };
    const data = await res.json().catch(() => ({}));
    return {
      online: Boolean(data?.ok),
      requiresToken: Boolean(data?.requiresToken),
    };
  } catch {
    return { online: false, requiresToken: false };
  } finally {
    clearTimeout(timer);
  }
}

export async function discoverProviders({ force = false } = {}) {
  const bridge = getBridgeConfig();
  const query = force ? "?refresh=1" : "";

  const backendPromise = (() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9500);
    return fetch(`${API_BASE_URL}/providers/discover${query}`, {
      headers: getAuthHeaders(),
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .finally(() => clearTimeout(timer));
  })();

  const [backendRes, bridgeHealth] = await Promise.all([
    backendPromise,
    probeBridgeHealth(bridge.url),
  ]);

  let bridgeDiscovery = null;
  let bridgeAuthError = null;
  if (bridgeHealth.online) {
    try {
      const res = await fetch(`${bridge.url}/v1/providers${query}`, {
        headers: getBridgeHeaders(bridge),
      });
      if (res.ok) {
        const json = await res.json();
        bridgeDiscovery = json?.data || null;
      } else if (res.status === 401) {
        bridgeAuthError = "Pairing token required";
      }
    } catch {
      bridgeDiscovery = null;
    }
  }

  const backendProviders = backendRes?.data?.providers || [];
  const bridgeProviders = bridgeDiscovery?.providers || [];
  const bridgeById = new Map(bridgeProviders.map((p) => [p.id, p]));
  const backendById = new Map(backendProviders.map((p) => [p.id, p]));

  const baseList = bridgeProviders.length && !backendProviders.length
    ? bridgeProviders
    : backendProviders;

  const seenIds = new Set();
  const mergedProviders = baseList.map((p) => {
    seenIds.add(p.id);
    const fromBridge = bridgeById.get(p.id);
    if (fromBridge && (!p.installed || p.requiresBridge || fromBridge.installed)) {
      return { ...fromBridge, viaBridge: true };
    }
    return p;
  });

  // Include any new providers exposed by local slideos-bridge that remote backend doesn't list yet
  for (const bp of bridgeProviders) {
    if (!seenIds.has(bp.id)) {
      const fromBackend = backendById.get(bp.id);
      mergedProviders.unshift(fromBackend && fromBackend.installed ? fromBackend : { ...bp, viaBridge: true });
      seenIds.add(bp.id);
    }
  }

  return {
    localCliEnabled: Boolean(backendRes?.data?.localCliEnabled || bridgeDiscovery?.localCliEnabled),
    bridge: {
      url: bridge.url,
      online: bridgeHealth.online,
      requiresToken: bridgeHealth.requiresToken,
      authError: bridgeAuthError,
    },
    providers: mergedProviders,
  };
}

export async function fetchTarget(target, url, options) {
  try {
    return await fetch(url, options);
  } catch (err) {
    if (err?.name === "AbortError") throw err;
    const isNetwork =
      err?.name === "TypeError" ||
      err?.message === "Failed to fetch" ||
      String(err?.message || "").toLowerCase().includes("fetch");
    if (!isNetwork) throw err;

    const helpful =
      target?.mode === "bridge"
        ? new Error(
            `Local AI Bridge (${target.baseUrl}) is offline. Run "node bridge/server.js" on your PC and click Connect in AI Engine Hub.`
          )
        : new Error(
            `Unable to reach the SlideOS backend (${target?.baseUrl || API_BASE_URL}). Please verify your connection or server status.`
          );
    helpful.isNetworkError = true;
    helpful.isBridgeError = target?.mode === "bridge";
    throw helpful;
  }
}

export async function testProviderConnection(config) {
  const target = resolveExecutionTarget(config);
  const endpoint =
    target.mode === "bridge"
      ? `${target.baseUrl}/v1/providers/test`
      : `${target.baseUrl}/providers/test`;

  const res = await fetchTarget(target, endpoint, {
    method: "POST",
    headers: target.headers,
    body: JSON.stringify({ customModelConfig: config }),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error || `Connection test failed (${res.status})`);
  }
  return json.data;
}

/**
 * Resolve any `sourceAttachmentId` references returned by `/generate` or bridge
 * `/v1/generate` back to the original client-side attached image payload.
 */
function attachUserImagesToDeckSlides(slides, images) {
  if (!Array.isArray(slides) || !Array.isArray(images) || images.length === 0) {
    return slides;
  }
  const byId = new Map(
    images.filter((img) => img?.id && img?.dataUrl).map((img) => [img.id, img])
  );
  if (byId.size === 0) return slides;

  return slides.map((slide) => {
    const matched = slide?.sourceAttachmentId ? byId.get(slide.sourceAttachmentId) : null;
    if (!matched) return slide;
    const { sourceAttachmentId: _dropId, ...rest } = slide;
    return {
      ...rest,
      image: {
        url: matched.dataUrl,
        thumb: matched.thumbDataUrl || matched.dataUrl,
        alt: matched.name || slide.heading || "Attached visual",
        source: "user-attachment",
      },
    };
  });
}

/**
 * Unified deck generation & remix caller.
 * Uses backend `/generate` directly for cloud/local backend providers, and routes
 * synthesis via `slideos-bridge` + `/generate/images` when targeting a PC CLI from
 * a hosted frontend.
 */
export async function generatePresentationWithActiveEngine(payload, { headers: overrideHeaders } = {}) {
  const customModelConfig = getCustomModelConfig();
  const target = resolveExecutionTarget(customModelConfig);

  if (target.mode === "bridge") {
    const genRes = await fetchTarget(target, `${target.baseUrl}/v1/generate`, {
      method: "POST",
      headers: target.headers,
      body: JSON.stringify({
        ...payload,
        customModelConfig,
      }),
    });
    const genJson = await genRes.json().catch(() => ({}));
    if (!genRes.ok) {
      throw new Error(genJson?.error || "Bridge generation failed");
    }

    const deck = genJson.data;
    try {
      const imgRes = await fetch(`${API_BASE_URL}/generate/images`, {
        method: "POST",
        headers: overrideHeaders || getAuthHeaders(),
        body: JSON.stringify({
          slides: deck.slides || [],
          pdfContext: payload.pdfContext || null,
          imageStrategy: payload.imageStrategy || "mimic",
          theme: payload.theme,
        }),
      });
      if (imgRes.ok) {
        const imgJson = await imgRes.json();
        if (Array.isArray(imgJson?.data?.slides)) {
          deck.slides = imgJson.data.slides;
        }
      }
    } catch {
      // Keep generated deck even if image enrichment fails offline
    }
    deck.slides = attachUserImagesToDeckSlides(deck.slides || [], payload.images);
    return { ok: true, status: 200, data: { success: true, data: deck } };
  }

  const bodyPayload = customModelConfig
    ? { ...payload, customModelConfig }
    : payload;

  const res = await fetchTarget(target, `${API_BASE_URL}/generate`, {
    method: "POST",
    headers: overrideHeaders || getAuthHeaders(),
    body: JSON.stringify(bodyPayload),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}
