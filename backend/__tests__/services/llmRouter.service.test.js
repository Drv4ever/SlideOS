jest.mock("../../src/services/llm/cliAdapters.js", () => ({
  runCliProvider: jest.fn(),
}));

import { runCliProvider } from "../../src/services/llm/cliAdapters.js";
import {
  invokeLLM,
  normalizeProviderConfig,
  providerSupportsVision,
  testProviderConnection,
} from "../../src/services/llm/llmRouter.service.js";

describe("llmRouter.service", () => {
  const origNodeEnv = process.env.NODE_ENV;
  const origAllowCli = process.env.ENABLE_LOCAL_CLI_PROVIDERS;
  const origFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NODE_ENV = "test";
    delete process.env.ENABLE_LOCAL_CLI_PROVIDERS;
    global.fetch = jest.fn();
  });

  afterAll(() => {
    process.env.NODE_ENV = origNodeEnv;
    if (origAllowCli === undefined) delete process.env.ENABLE_LOCAL_CLI_PROVIDERS;
    else process.env.ENABLE_LOCAL_CLI_PROVIDERS = origAllowCli;
    global.fetch = origFetch;
  });

  test("providerSupportsVision returns false for PC CLI providers and true for HTTP providers", () => {
    expect(providerSupportsVision({ provider: "antigravity-cli" })).toBe(false);
    expect(providerSupportsVision({ provider: "codex-cli" })).toBe(false);
    expect(providerSupportsVision({ provider: "claude-cli" })).toBe(false);
    expect(providerSupportsVision({ provider: "gemini" })).toBe(true);
    expect(providerSupportsVision({ provider: "groq" })).toBe(true);
  });

  test("normalizeProviderConfig maps aliases and infers ollama from localhost URL", () => {
    expect(normalizeProviderConfig({ provider: "agy" }).provider).toBe("antigravity-cli");
    expect(normalizeProviderConfig({ provider: "codex" }).provider).toBe("codex-cli");
    expect(normalizeProviderConfig({ baseUrl: "http://localhost:11434/v1" }).provider).toBe("ollama");
  });

  test("blocks local CLI execution in production unless ENABLE_LOCAL_CLI_PROVIDERS=true", async () => {
    process.env.NODE_ENV = "production";
    await expect(
      invokeLLM({
        providerConfig: { provider: "antigravity-cli" },
        messages: [{ role: "user", content: "Hi" }],
      })
    ).rejects.toMatchObject({ code: "BRIDGE_REQUIRED", status: 403 });

    runCliProvider.mockResolvedValue({ content: "OK", provider: "antigravity-cli", model: "default" });
    const bridged = await invokeLLM({
      providerConfig: { provider: "antigravity-cli" },
      messages: [{ role: "user", content: "Hi" }],
      allowLocalCli: true,
    });
    expect(bridged.content).toBe("OK");
  });

  test("strips response_format for Ollama local endpoints", async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: '{"reply":"hi"}' } }] }),
    });

    await invokeLLM({
      providerConfig: {
        provider: "ollama",
        baseUrl: "http://127.0.0.1:11434/v1",
        model: "llama3:latest",
      },
      messages: [{ role: "user", content: "Hello" }],
      jsonMode: true,
    });

    const body = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(body.response_format).toBeUndefined();
    expect(body.model).toBe("llama3:latest");
  });

  test("routes Anthropic provider to /v1/messages with x-api-key header", async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({ content: [{ text: "OK" }] }),
    });

    const res = await testProviderConnection({
      providerConfig: {
        provider: "anthropic",
        apiKey: "sk-ant-test",
        model: "claude-sonnet-4-20250514",
      },
    });

    expect(global.fetch).toHaveBeenCalledWith(
      "https://api.anthropic.com/v1/messages",
      expect.objectContaining({
        headers: expect.objectContaining({
          "x-api-key": "sk-ant-test",
          "anthropic-version": "2023-06-01",
        }),
      })
    );
    expect(res.ok).toBe(true);
    expect(res.reply).toBe("OK");
  });
});
