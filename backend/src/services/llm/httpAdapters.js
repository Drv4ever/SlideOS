const DEFAULT_GROQ_BASE_URL = "https://api.groq.com/openai/v1";
const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";
const FALLBACK_GROQ_MODEL = "openai/gpt-oss-20b";
const GROQ_VISION_PRIMARY = "qwen/qwen3.8-27b";
const GROQ_VISION_FALLBACK = "meta-llama/llama-4-scout-17b-16e-instruct";
const DEFAULT_GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai";
const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
const DEFAULT_OPENAI_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_OPENAI_MODEL = "gpt-4o-mini";
const DEFAULT_OLLAMA_BASE_URL = "http://127.0.0.1:11434/v1";
const DEFAULT_OLLAMA_MODEL = "llama3:latest";
const DEFAULT_ANTHROPIC_BASE_URL = "https://api.anthropic.com/v1";
const DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-4-20250514";

export const PROVIDER_DEFAULTS = {
  groq: {
    baseUrl: DEFAULT_GROQ_BASE_URL,
    model: DEFAULT_GROQ_MODEL,
    supportsJsonMode: true,
    supportsVision: true,
  },
  gemini: {
    baseUrl: DEFAULT_GEMINI_BASE_URL,
    model: DEFAULT_GEMINI_MODEL,
    supportsJsonMode: true,
    supportsVision: true,
  },
  openai: {
    baseUrl: DEFAULT_OPENAI_BASE_URL,
    model: DEFAULT_OPENAI_MODEL,
    supportsJsonMode: true,
    supportsVision: true,
  },
  ollama: {
    baseUrl: DEFAULT_OLLAMA_BASE_URL,
    model: DEFAULT_OLLAMA_MODEL,
    supportsJsonMode: false,
    supportsVision: true,
  },
  anthropic: {
    baseUrl: DEFAULT_ANTHROPIC_BASE_URL,
    model: DEFAULT_ANTHROPIC_MODEL,
    supportsJsonMode: false,
    supportsVision: true,
  },
  custom: {
    baseUrl: DEFAULT_GROQ_BASE_URL,
    model: DEFAULT_GROQ_MODEL,
    supportsJsonMode: false,
    supportsVision: true,
  },
};

export function isLocalUrl(url = "") {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(String(url).trim());
}

export function hasMessageAttachments(messages = []) {
  return Array.isArray(messages) && messages.some((m) => Array.isArray(m?.attachments) && m.attachments.length > 0);
}

export function parseDataUrl(dataUrl = "") {
  const match = String(dataUrl || "").match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return null;
  let mediaType = match[1].toLowerCase();
  if (mediaType === "image/jpg") mediaType = "image/jpeg";
  return {
    mediaType,
    data: match[2].replace(/\s+/g, ""),
  };
}

export function formatOpenAiMessages(systemPrompt, messages = []) {
  const formatted = messages.map((m) => {
    const validImages = Array.isArray(m?.attachments)
      ? m.attachments.filter((a) => a && typeof a.dataUrl === "string" && a.dataUrl.startsWith("data:image/"))
      : [];

    if (validImages.length === 0) {
      return { role: m.role, content: m.content };
    }

    return {
      role: m.role,
      content: [
        { type: "text", text: String(m.content || "Analyze the attached image(s).") },
        ...validImages.map((img) => ({
          type: "image_url",
          image_url: { url: img.dataUrl },
        })),
      ],
    };
  });

  return systemPrompt
    ? [{ role: "system", content: systemPrompt }, ...formatted]
    : formatted;
}

export function formatAnthropicMessages(messages = []) {
  return messages
    .filter((m) => m && (m.role === "user" || m.role === "assistant"))
    .map((m) => {
      const validImages = Array.isArray(m?.attachments)
        ? m.attachments.map((a) => parseDataUrl(a?.dataUrl)).filter(Boolean)
        : [];

      if (validImages.length === 0) {
        return {
          role: m.role,
          content: typeof m.content === "string" ? m.content : JSON.stringify(m.content),
        };
      }

      return {
        role: m.role,
        content: [
          ...validImages.map((img) => ({
            type: "image",
            source: {
              type: "base64",
              media_type: img.mediaType,
              data: img.data,
            },
          })),
          {
            type: "text",
            text:
              (typeof m.content === "string"
                ? m.content.trim()
                : JSON.stringify(m.content)) || "Analyze the attached image(s).",
          },
        ],
      };
    });
}

/**
 * Consume an OpenAI-compatible Server-Sent Events stream into assembled text.
 */
async function readOpenAiSseStream(response, onEvent) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let fullContent = "";

  const handleLine = (line) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) return;
    const payload = trimmed.slice(5).trim();
    if (!payload || payload === "[DONE]") return;
    try {
      const parsed = JSON.parse(payload);
      const delta = parsed?.choices?.[0]?.delta?.content;
      if (typeof delta === "string" && delta.length > 0) {
        fullContent += delta;
        onEvent?.({ type: "delta", text: delta });
      }
    } catch {
      // Ignore partial JSON frames
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || "";
    for (const line of lines) handleLine(line);
  }
  if (buffer.trim()) handleLine(buffer);

  return fullContent;
}

/**
 * Consume an Anthropic Messages API SSE stream into assembled text.
 */
async function readAnthropicSseStream(response, onEvent) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let fullContent = "";

  const handleLine = (line) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) return;
    const payload = trimmed.slice(5).trim();
    if (!payload) return;
    try {
      const parsed = JSON.parse(payload);
      if (parsed.type === "content_block_delta" && typeof parsed.delta?.text === "string") {
        fullContent += parsed.delta.text;
        onEvent?.({ type: "delta", text: parsed.delta.text });
      }
    } catch {
      // Ignore partial JSON frames
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || "";
    for (const line of lines) handleLine(line);
  }
  if (buffer.trim()) handleLine(buffer);

  return fullContent;
}

export async function callOpenAiCompatible({
  provider = "groq",
  baseUrl,
  apiKey,
  model,
  messages = [],
  systemPrompt = "",
  temperature = 0.7,
  maxTokens = null,
  jsonMode = false,
  stream = false,
  signal = null,
  onEvent = null,
  allowGroqFallback = true,
}) {
  const defaults = PROVIDER_DEFAULTS[provider] || PROVIDER_DEFAULTS.custom;
  const resolvedBaseUrl = String(baseUrl || defaults.baseUrl).replace(/\/+$/, "");
  const hasImages = hasMessageAttachments(messages);
  const isGroq = provider === "groq" || resolvedBaseUrl.includes("api.groq.com");
  const isGemini = provider === "gemini" || resolvedBaseUrl.includes("generativelanguage.googleapis.com");
  const isOpenAi = provider === "openai" || resolvedBaseUrl.includes("api.openai.com");
  const supportsJsonFormat = isGroq || isGemini || isOpenAi || defaults.supportsJsonMode;

  let resolvedModel = model || defaults.model;
  if (
    isGroq &&
    hasImages &&
    (!resolvedModel || !/llama-4|vision|qwen3\.8|scout|maverick/i.test(resolvedModel))
  ) {
    resolvedModel = GROQ_VISION_PRIMARY;
  }

  const fullMessages = formatOpenAiMessages(systemPrompt, messages);

  const executeRequest = async (targetModel, includeJsonFormat = supportsJsonFormat && jsonMode) => {
    const payload = {
      model: targetModel,
      temperature,
      ...(includeJsonFormat ? { response_format: { type: "json_object" } } : {}),
      ...(maxTokens ? { max_tokens: maxTokens } : {}),
      ...(stream ? { stream: true } : {}),
      messages: fullMessages,
    };

    const headers = {
      "Content-Type": "application/json",
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    };

    const fetchOptions = {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      ...(signal ? { signal } : {}),
    };

    const response = await fetch(`${resolvedBaseUrl}/chat/completions`, fetchOptions);

    if (!response.ok) {
      const errorText = await response.text();
      const prefix = isGroq ? "Groq API request failed" : `${provider} API request failed`;
      const err = new Error(`${prefix}: ${response.status} ${errorText}`);
      err.status = response.status;
      throw err;
    }

    if (stream && response.body && typeof response.body.getReader === "function") {
      const content = await readOpenAiSseStream(response, onEvent);
      return { content, model: targetModel, provider };
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error(
        isGroq
          ? "Groq response did not include any content."
          : `${provider} response did not include any content.`
      );
    }
    return { content, model: targetModel, provider };
  };

  try {
    return await executeRequest(resolvedModel);
  } catch (err) {
    if (
      hasImages &&
      supportsJsonFormat &&
      jsonMode &&
      err.status === 400 &&
      /response_format|json_object/i.test(err.message)
    ) {
      return executeRequest(resolvedModel, false);
    }
    if (
      isGroq &&
      hasImages &&
      resolvedModel === GROQ_VISION_PRIMARY &&
      (err.status === 404 || err.status === 429 || err.status === 400)
    ) {
      console.warn(
        `Groq vision model ${GROQ_VISION_PRIMARY} hit ${err.status}, retrying with ${GROQ_VISION_FALLBACK}`
      );
      return executeRequest(GROQ_VISION_FALLBACK);
    }
    if (
      allowGroqFallback &&
      isGroq &&
      resolvedModel === DEFAULT_GROQ_MODEL &&
      (err.status === 429 || err.status === 413)
    ) {
      console.warn(
        `Primary model ${DEFAULT_GROQ_MODEL} hit ${err.status}, retrying with ${FALLBACK_GROQ_MODEL}`
      );
      return executeRequest(FALLBACK_GROQ_MODEL);
    }
    throw err;
  }
}

export async function callAnthropicApi({
  baseUrl = DEFAULT_ANTHROPIC_BASE_URL,
  apiKey,
  model = DEFAULT_ANTHROPIC_MODEL,
  messages = [],
  systemPrompt = "",
  temperature = 0.5,
  maxTokens = 4096,
  stream = false,
  signal = null,
  onEvent = null,
}) {
  if (!apiKey) {
    const err = new Error("Anthropic API key is required.");
    err.status = 401;
    throw err;
  }

  const resolvedBase = String(baseUrl || DEFAULT_ANTHROPIC_BASE_URL).replace(/\/+$/, "");
  const cleanMessages = formatAnthropicMessages(messages);

  const payload = {
    model: model || DEFAULT_ANTHROPIC_MODEL,
    max_tokens: maxTokens || 4096,
    temperature,
    ...(systemPrompt ? { system: systemPrompt } : {}),
    ...(stream ? { stream: true } : {}),
    messages: cleanMessages,
  };

  const response = await fetch(`${resolvedBase}/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(payload),
    ...(signal ? { signal } : {}),
  });

  if (!response.ok) {
    const errText = await response.text();
    const err = new Error(`Anthropic API request failed: ${response.status} ${errText}`);
    err.status = response.status;
    throw err;
  }

  if (stream && response.body && typeof response.body.getReader === "function") {
    const content = await readAnthropicSseStream(response, onEvent);
    return { content, model: payload.model, provider: "anthropic" };
  }

  const data = await response.json();
  const content = Array.isArray(data?.content)
    ? data.content.map((block) => block?.text || "").join("")
    : "";

  if (!content) {
    throw new Error("Anthropic response did not include any content.");
  }

  return { content, model: payload.model, provider: "anthropic" };
}
