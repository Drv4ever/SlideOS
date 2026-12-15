import {
  parseDataUrl,
  hasMessageAttachments,
  formatOpenAiMessages,
  formatAnthropicMessages,
  callOpenAiCompatible,
  callAnthropicApi,
} from "../../src/services/llm/httpAdapters.js";

describe("httpAdapters multimodal image support", () => {
  const origFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn();
  });

  afterAll(() => {
    global.fetch = origFetch;
  });

  test("parseDataUrl normalizes image/jpg and rejects malformed strings", () => {
    expect(parseDataUrl("data:image/jpg;base64,/9j/4AAQ")).toEqual({
      mediaType: "image/jpeg",
      data: "/9j/4AAQ",
    });
    expect(parseDataUrl("https://example.com/test.png")).toBeNull();
    expect(parseDataUrl("")).toBeNull();
  });

  test("hasMessageAttachments detects attachment presence accurately", () => {
    expect(hasMessageAttachments([{ role: "user", content: "hi" }])).toBe(false);
    expect(
      hasMessageAttachments([
        {
          role: "user",
          content: "see chart",
          attachments: [{ id: "1", dataUrl: "data:image/png;base64,AAA" }],
        },
      ])
    ).toBe(true);
  });

  test("formatOpenAiMessages converts attached images into image_url blocks", () => {
    const msgs = formatOpenAiMessages("Sys prompt", [
      { role: "assistant", content: "Previous" },
      {
        role: "user",
        content: "",
        attachments: [{ id: "a1", dataUrl: "data:image/png;base64,AAA" }],
      },
    ]);

    expect(msgs[0]).toEqual({ role: "system", content: "Sys prompt" });
    expect(msgs[1]).toEqual({ role: "assistant", content: "Previous" });
    expect(msgs[2]).toEqual({
      role: "user",
      content: [
        { type: "text", text: "Analyze the attached image(s)." },
        { type: "image_url", image_url: { url: "data:image/png;base64,AAA" } },
      ],
    });
  });

  test("formatAnthropicMessages builds base64 image blocks and non-empty text", () => {
    const msgs = formatAnthropicMessages([
      {
        role: "user",
        content: "",
        attachments: [{ id: "a1", dataUrl: "data:image/png;base64,AAA" }],
      },
    ]);

    expect(msgs).toEqual([
      {
        role: "user",
        content: [
          {
            type: "image",
            source: { type: "base64", media_type: "image/png", data: "AAA" },
          },
          { type: "text", text: "Analyze the attached image(s)." },
        ],
      },
    ]);
  });

  test("callOpenAiCompatible auto-switches Groq text models to vision model and falls back cleanly", async () => {
    global.fetch
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        text: async () => "rate limited",
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: "Q4 revenue grew 32%" } }],
        }),
      });

    const result = await callOpenAiCompatible({
      provider: "groq",
      apiKey: "gsk_test",
      model: "llama-3.3-70b-versatile",
      jsonMode: true,
      messages: [
        {
          role: "user",
          content: "Summarize metrics in this image",
          attachments: [{ id: "1", dataUrl: "data:image/png;base64,AAA" }],
        },
      ],
    });

    const firstBody = JSON.parse(global.fetch.mock.calls[0][1].body);
    const secondBody = JSON.parse(global.fetch.mock.calls[1][1].body);
    expect(firstBody.model).toBe("qwen/qwen3.8-27b");
    expect(secondBody.model).toBe("meta-llama/llama-4-scout-17b-16e-instruct");
    expect(result.content).toBe("Q4 revenue grew 32%");
    expect(result.model).toBe("meta-llama/llama-4-scout-17b-16e-instruct");
  });

  test("callOpenAiCompatible strips response_format when multimodal 400 rejects json_object", async () => {
    global.fetch
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        text: async () => "response_format json_object not supported with image inputs",
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: '{"reply":"ok"}' } }],
        }),
      });

    const result = await callOpenAiCompatible({
      provider: "openai",
      apiKey: "sk-test",
      model: "gpt-4o-mini",
      jsonMode: true,
      messages: [
        {
          role: "user",
          content: "Read screenshot",
          attachments: [{ id: "1", dataUrl: "data:image/png;base64,AAA" }],
        },
      ],
    });

    const firstBody = JSON.parse(global.fetch.mock.calls[0][1].body);
    const secondBody = JSON.parse(global.fetch.mock.calls[1][1].body);
    expect(firstBody.response_format).toEqual({ type: "json_object" });
    expect(secondBody.response_format).toBeUndefined();
    expect(result.content).toBe('{"reply":"ok"}');
  });

  test("callAnthropicApi sends base64 image blocks and system prompt", async () => {
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ content: [{ text: "I see a revenue bar chart." }] }),
    });

    const result = await callAnthropicApi({
      apiKey: "sk-ant-test",
      systemPrompt: "You are helpful",
      messages: [
        {
          role: "user",
          content: "Explain chart",
          attachments: [{ id: "1", dataUrl: "data:image/jpeg;base64,/9j/4A==" }],
        },
      ],
    });

    const body = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(body.system).toBe("You are helpful");
    expect(body.messages[0].content[0]).toEqual({
      type: "image",
      source: { type: "base64", media_type: "image/jpeg", data: "/9j/4A==" },
    });
    expect(result.content).toBe("I see a revenue bar chart.");
  });
});
