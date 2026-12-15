import { runCliProvider } from "./cliAdapters.js";
import {
  callAnthropicApi,
  callOpenAiCompatible,
  hasMessageAttachments,
  isLocalUrl,
  PROVIDER_DEFAULTS,
} from "./httpAdapters.js";
import { isLocalCliExecutionAllowed } from "./providerDiscovery.service.js";

const CLI_PROVIDER_ALIASES = {
  "antigravity-cli": "antigravity-cli",
  agy: "antigravity-cli",
  "codex-cli": "codex-cli",
  codex: "codex-cli",
  "claude-cli": "claude-cli",
  claude: "claude-cli",
  "opencode-cli": "opencode-cli",
  opencode: "opencode-cli",
};

export function normalizeProviderId(provider = "") {
  const lower = String(provider || "").trim().toLowerCase();
  if (!lower) return "groq";
  return CLI_PROVIDER_ALIASES[lower] || lower;
}

export function isCliProvider(provider) {
  return Boolean(CLI_PROVIDER_ALIASES[String(provider || "").trim().toLowerCase()]);
}

export function normalizeProviderConfig(customModelConfig = null) {
  if (!customModelConfig || typeof customModelConfig !== "object") {
    return {
      provider: "groq",
      model: PROVIDER_DEFAULTS.groq.model,
      baseUrl: PROVIDER_DEFAULTS.groq.baseUrl,
      apiKey: "",
    };
  }

  let provider = normalizeProviderId(customModelConfig.provider);
  const baseUrl = String(customModelConfig.baseUrl || "").trim();

  // Infer provider when legacy config only provided baseUrl
  if (!customModelConfig.provider && baseUrl) {
    if (baseUrl.includes("11434")) provider = "ollama";
    else if (baseUrl.includes("generativelanguage.googleapis.com")) provider = "gemini";
    else if (baseUrl.includes("api.anthropic.com")) provider = "anthropic";
    else if (baseUrl.includes("api.openai.com")) provider = "openai";
    else if (!baseUrl.includes("api.groq.com")) provider = "custom";
  }

  const defaults = PROVIDER_DEFAULTS[provider] || {};

  return {
    provider,
    model: String(customModelConfig.model || defaults.model || "").trim(),
    baseUrl: baseUrl || defaults.baseUrl || "",
    apiKey: String(customModelConfig.apiKey || "").trim(),
  };
}

export function providerSupportsVision(customModelConfig = null) {
  const normalized = normalizeProviderConfig(customModelConfig);
  if (isCliProvider(normalized.provider)) {
    return false;
  }
  return true;
}

export function providerSupportsChatImages() {
  return true;
}

async function describeImagesForTextFallback(messages = [], signal = null) {
  const groqKey = process.env.GROQ_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  const provider = groqKey ? "groq" : geminiKey ? "gemini" : null;
  const apiKey = groqKey || geminiKey;
  if (!provider || !apiKey) return null;

  const attachedMessages = messages.filter((m) => Array.isArray(m?.attachments) && m.attachments.length > 0);
  if (attachedMessages.length === 0) return null;

  const res = await callOpenAiCompatible({
    provider,
    apiKey,
    systemPrompt: "Describe every attached image factually in detail (layout, headings, numbers, charts, visual style, and UI components) so a presentation assistant can act on it.",
    messages: attachedMessages.map((m) => ({
      role: "user",
      content: m.content || "Describe attached image(s).",
      attachments: m.attachments,
    })),
    temperature: 0.2,
    maxTokens: 1024,
    jsonMode: false,
    signal,
  });

  return res?.content || null;
}

export async function invokeLLM({
  providerConfig = null,
  messages = [],
  systemPrompt = "",
  jsonSchema = null,
  jsonMode = false,
  temperature = 0.7,
  maxTokens = null,
  stream = false,
  signal = null,
  onEvent = null,
  allowLocalCli = null,
  allowGroqFallback = true,
  timeoutMs = 120000,
}) {
  const normalized = normalizeProviderConfig(providerConfig);

  if (isCliProvider(normalized.provider)) {
    if (!isLocalCliExecutionAllowed(allowLocalCli)) {
      const err = new Error(
        `Local CLI provider "${normalized.provider}" cannot execute on a remote server. Start slideos-bridge on your PC to run local CLI accounts.`
      );
      err.status = 403;
      err.code = "BRIDGE_REQUIRED";
      throw err;
    }

    return runCliProvider(normalized.provider, {
      systemPrompt,
      messages,
      model: normalized.model,
      jsonSchema,
      stream,
      timeoutMs,
      signal,
      onEvent,
    });
  }

  if (normalized.provider === "anthropic") {
    const apiKey = normalized.apiKey || process.env.ANTHROPIC_API_KEY;
    return callAnthropicApi({
      baseUrl: normalized.baseUrl,
      apiKey,
      model: normalized.model,
      messages,
      systemPrompt,
      temperature,
      maxTokens,
      stream,
      signal,
      onEvent,
    });
  }

  let apiKey = normalized.apiKey;
  if (!apiKey) {
    if (normalized.provider === "groq") {
      apiKey = process.env.GROQ_API_KEY;
    } else if (normalized.provider === "gemini") {
      apiKey = process.env.GEMINI_API_KEY;
    }
  }

  if (!apiKey && !isLocalUrl(normalized.baseUrl)) {
    if (normalized.provider === "groq") {
      throw new Error("GROQ_API_KEY is not defined. Check your .env file.");
    }
    const err = new Error(`API key is required for provider "${normalized.provider}".`);
    err.status = 401;
    throw err;
  }

  try {
    return await callOpenAiCompatible({
      provider: normalized.provider,
      baseUrl: normalized.baseUrl,
      apiKey,
      model: normalized.model,
      messages,
      systemPrompt,
      temperature,
      maxTokens,
      jsonMode,
      stream,
      signal,
      onEvent,
      allowGroqFallback,
    });
  } catch (err) {
    // Graceful multimodal fallback if a custom/Ollama endpoint rejects image_url arrays
    if (
      hasMessageAttachments(messages) &&
      (err.status === 400 || err.status === 422) &&
      normalized.provider !== "groq"
    ) {
      const description = await describeImagesForTextFallback(messages, signal).catch(() => null);
      if (description) {
        const textOnlyMessages = messages.map((m) =>
          Array.isArray(m?.attachments) && m.attachments.length > 0
            ? {
                role: m.role,
                content: `${m.content || ""}\n\n[ATTACHED IMAGE VISUAL DIGEST]\n${description}`.trim(),
              }
            : m
        );
        return callOpenAiCompatible({
          provider: normalized.provider,
          baseUrl: normalized.baseUrl,
          apiKey,
          model: normalized.model,
          messages: textOnlyMessages,
          systemPrompt,
          temperature,
          maxTokens,
          jsonMode,
          stream,
          signal,
          onEvent,
          allowGroqFallback,
        });
      }
    }
    throw err;
  }
}

export async function testProviderConnection({ providerConfig = null, allowLocalCli = null } = {}) {
  const startedAt = Date.now();
  const result = await invokeLLM({
    providerConfig,
    systemPrompt: "Respond briefly with OK.",
    messages: [{ role: "user", content: "Reply with the single word: OK" }],
    temperature: 0,
    maxTokens: 256,
    jsonMode: false,
    stream: false,
    allowLocalCli,
    allowGroqFallback: false,
    timeoutMs: 30000,
  });

  return {
    ok: true,
    latencyMs: Date.now() - startedAt,
    provider: result.provider,
    model: result.model,
    reply: String(result.content || "").trim().slice(0, 120),
  };
}
