import EventEmitter from "events";
import fs from "fs/promises";

jest.mock("child_process", () => ({
  execFile: jest.fn(),
  spawn: jest.fn(),
}));

import { execFile, spawn } from "child_process";
import {
  clearBinaryCache,
  ensureCodexStrictSchema,
  isCodexStrictSchemaSupported,
  parseAgyOutput,
  parseClaudeOutput,
  parseCodexOutput,
  parseOpencodeOutput,
  runAntigravityCli,
  runClaudeCli,
  runCodexCli,
  runOpencodeCli,
} from "../../src/services/llm/cliAdapters.js";

function createMockChild({ stdoutChunks = [], stderrChunks = [], exitCode = 0, autoClose = true } = {}) {
  const child = new EventEmitter();
  child.pid = 4321;
  child.killed = false;
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.stdin = {
    written: "",
    write(data) {
      this.written += data;
    },
    end: jest.fn(() => {
      if (!autoClose) return;
      process.nextTick(() => {
        stdoutChunks.forEach((c) => child.stdout.emit("data", Buffer.from(c)));
        stderrChunks.forEach((c) => child.stderr.emit("data", Buffer.from(c)));
        child.emit("close", exitCode);
      });
    }),
  };
  child.kill = jest.fn(() => {
    child.killed = true;
    process.nextTick(() => child.emit("close", 1));
  });
  return child;
}

describe("cliAdapters", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearBinaryCache();
    execFile.mockImplementation((cmd, args, opts, cb) => {
      const callback = typeof opts === "function" ? opts : cb;
      if (cmd === "where.exe" || cmd === "which") {
        const target = args[0];
        const fakePath =
          process.platform === "win32"
            ? `C:\\Program Files\\CLI\\${target}.exe`
            : `/usr/local/bin/${target}`;
        return callback(null, `${fakePath}\n`, "");
      }
      return callback(null, "", "");
    });
  });

  test("ensureCodexStrictSchema enforces additionalProperties: false and required keys, and detects dynamic objects", () => {
    const schema = {
      type: "object",
      properties: {
        title: { type: "string" },
        slides: {
          type: "array",
          items: {
            type: "object",
            properties: {
              heading: { type: "string" },
              leftTitle: { type: "string" },
            },
            required: ["heading"],
          },
        },
      },
      required: ["title", "slides"],
    };
    expect(isCodexStrictSchemaSupported(schema)).toBe(true);
    const strict = ensureCodexStrictSchema(schema);
    expect(strict.additionalProperties).toBe(false);
    expect(strict.properties.slides.items.additionalProperties).toBe(false);
    expect(strict.properties.slides.items.required).toEqual(["heading", "leftTitle"]);
    expect(strict.properties.slides.items.properties.leftTitle.type).toEqual(["string", "null"]);
    expect(schema.additionalProperties).toBeUndefined();

    const dynamicSchema = {
      type: "object",
      properties: {
        actions: {
          type: "array",
          items: {
            type: "object",
            properties: { type: { type: "string" }, params: { type: "object" } },
            required: ["type", "params"],
          },
        },
      },
    };
    expect(isCodexStrictSchemaSupported(dynamicSchema)).toBe(false);
  });

  test("parseAgyOutput handles json and stream-json NDJSON", () => {
    expect(parseAgyOutput(JSON.stringify({ result: '{"ok":true}' }), false)).toBe('{"ok":true}');

    const ndjson = [
      JSON.stringify({ type: "thought", thought: "Analyzing" }),
      JSON.stringify({ delta: '{"status":' }),
      JSON.stringify({ delta: '"done"}' }),
    ].join("\n");
    expect(parseAgyOutput(ndjson, true)).toBe('{"status":"done"}');
  });

  test("parseCodexOutput prefers output file and falls back to JSONL agent_message", () => {
    expect(parseCodexOutput('{"type":"turn.started"}', '{"title":"Deck"}')).toBe('{"title":"Deck"}');
    const jsonl = JSON.stringify({
      type: "item.completed",
      item: { type: "agent_message", text: '{"reply":"Hi"}' },
    });
    expect(parseCodexOutput(jsonl, "")).toBe('{"reply":"Hi"}');
  });

  test("parseClaudeOutput extracts structured_output and stream deltas", () => {
    expect(parseClaudeOutput(JSON.stringify({ structured_output: { title: "Deck" } }), false)).toBe(
      '{"title":"Deck"}'
    );
    const stream = [
      JSON.stringify({ type: "content_block_delta", delta: { text: "Hello " } }),
      JSON.stringify({ type: "content_block_delta", delta: { text: "world" } }),
    ].join("\n");
    expect(parseClaudeOutput(stream, true)).toBe("Hello world");
  });

  test("runAntigravityCli spawns agy with shell:false and parses output", async () => {
    const child = createMockChild({
      stdoutChunks: [JSON.stringify({ result: '{"title":"AGY Deck","slides":[]}' })],
    });
    spawn.mockReturnValue(child);

    const res = await runAntigravityCli({
      systemPrompt: "Sys",
      messages: [{ role: "user", content: "Make deck" }],
      model: "gemini-3-pro",
      jsonSchema: { type: "object", properties: { title: { type: "string" } } },
    });

    expect(spawn).toHaveBeenCalledWith(
      expect.stringContaining("agy"),
      expect.arrayContaining(["-p", expect.stringContaining("Make deck"), "--output-format", "json", "--model", "gemini-3-pro", "--json-schema"]),
      expect.objectContaining({ shell: false })
    );
    expect(res.content).toBe('{"title":"AGY Deck","slides":[]}');
    expect(res.provider).toBe("antigravity-cli");
  });

  test("runCodexCli pipes prompt via stdin and reads -o output file", async () => {
    const writeSpy = jest.spyOn(fs, "writeFile").mockResolvedValue(undefined);
    const readSpy = jest.spyOn(fs, "readFile").mockResolvedValue('{"reply":"Codex ok"}');
    const rmSpy = jest.spyOn(fs, "rm").mockResolvedValue(undefined);

    const child = createMockChild({
      stdoutChunks: [JSON.stringify({ type: "turn.started" }) + "\n"],
    });
    spawn.mockReturnValue(child);

    const events = [];
    const res = await runCodexCli({
      systemPrompt: "Sys",
      messages: [{ role: "user", content: "Improve slide 1" }],
      model: "gpt-5.4",
      jsonSchema: { type: "object", properties: { reply: { type: "string" } } },
      onEvent: (ev) => events.push(ev),
    });

    expect(child.stdin.written).toContain("Improve slide 1");
    expect(spawn).toHaveBeenCalledWith(
      expect.stringContaining("codex"),
      expect.arrayContaining(["exec", "--json", "-o", expect.any(String), "--output-schema", expect.any(String), "--model", "gpt-5.4", "-"]),
      expect.objectContaining({ shell: false })
    );
    expect(res.content).toBe('{"reply":"Codex ok"}');
    expect(events.some((e) => e.type === "thinking")).toBe(true);
    expect(rmSpy).toHaveBeenCalled();

    writeSpy.mockRestore();
    readSpy.mockRestore();
    rmSpy.mockRestore();
  });

  test("runClaudeCli surfaces auth error with CLI_AUTH_REQUIRED when not signed in", async () => {
    const child = createMockChild({
      stderrChunks: ["Error: Not logged in. Please run claude auth login."],
      exitCode: 1,
    });
    spawn.mockReturnValue(child);

    await expect(
      runClaudeCli({
        systemPrompt: "Sys",
        messages: [{ role: "user", content: "Hello" }],
      })
    ).rejects.toMatchObject({
      code: "CLI_AUTH_REQUIRED",
      status: 401,
    });
  });

  test("runAntigravityCli kills child process on AbortSignal", async () => {
    const child = createMockChild({ autoClose: false });
    spawn.mockReturnValue(child);
    const controller = new AbortController();

    const promise = runAntigravityCli({
      systemPrompt: "Sys",
      messages: [{ role: "user", content: "Wait" }],
      signal: controller.signal,
    });

    setTimeout(() => controller.abort(), 15);

    await expect(promise).rejects.toMatchObject({ name: "AbortError" });
    expect(child.kill).toHaveBeenCalled();
  });

  test("runCodexCli writes temp image files, passes -i flags, and cleans up temp dir", async () => {
    const writeSpy = jest.spyOn(fs, "writeFile").mockResolvedValue(undefined);
    const readSpy = jest.spyOn(fs, "readFile").mockResolvedValue('{"reply":"Saw chart"}');
    const rmSpy = jest.spyOn(fs, "rm").mockResolvedValue(undefined);

    const child = createMockChild({
      stdoutChunks: [JSON.stringify({ type: "turn.completed" }) + "\n"],
    });
    spawn.mockReturnValue(child);

    const res = await runCodexCli({
      systemPrompt: "Sys",
      messages: [
        {
          role: "user",
          content: "Analyze this chart",
          attachments: [
            {
              id: "att-1",
              name: "chart.png",
              dataUrl: "data:image/png;base64,aGVsbG8=",
            },
          ],
        },
      ],
      model: "gpt-5.4",
    });

    expect(writeSpy).toHaveBeenCalledWith(
      expect.stringMatching(/attach-0\.png$/),
      expect.any(Buffer)
    );
    expect(spawn).toHaveBeenCalledWith(
      expect.stringContaining("codex"),
      expect.arrayContaining(["exec", "--json", "-i", expect.stringMatching(/attach-0\.png$/)]),
      expect.objectContaining({ shell: false })
    );
    expect(res.content).toBe('{"reply":"Saw chart"}');
    expect(rmSpy).toHaveBeenCalled();

    writeSpy.mockRestore();
    readSpy.mockRestore();
    rmSpy.mockRestore();
  });

  test("runClaudeCli switches to --input-format stream-json with base64 image blocks", async () => {
    const child = createMockChild({
      stdoutChunks: [JSON.stringify({ result: '{"reply":"Claude saw image"}' })],
    });
    spawn.mockReturnValue(child);

    const res = await runClaudeCli({
      systemPrompt: "Sys",
      messages: [
        {
          role: "user",
          content: "Describe screenshot",
          attachments: [
            {
              id: "att-2",
              name: "screen.jpg",
              dataUrl: "data:image/jpeg;base64,/9j/4AAQ",
            },
          ],
        },
      ],
    });

    expect(spawn).toHaveBeenCalledWith(
      expect.stringContaining("claude"),
      expect.arrayContaining(["--input-format", "stream-json", "--output-format", "json"]),
      expect.objectContaining({ shell: false })
    );
    const stdinObj = JSON.parse(child.stdin.written);
    expect(stdinObj.type).toBe("user");
    expect(stdinObj.message.content[0]).toEqual({
      type: "image",
      source: {
        type: "base64",
        media_type: "image/jpeg",
        data: "/9j/4AAQ",
      },
    });
    expect(res.content).toBe('{"reply":"Claude saw image"}');
  });

  test("runAntigravityCli grants --add-dir for temp attachment images and cleans up", async () => {
    const writeSpy = jest.spyOn(fs, "writeFile").mockResolvedValue(undefined);
    const rmSpy = jest.spyOn(fs, "rm").mockResolvedValue(undefined);

    const child = createMockChild({
      stdoutChunks: [JSON.stringify({ result: '{"reply":"AGY saw image"}' })],
    });
    spawn.mockReturnValue(child);

    const res = await runAntigravityCli({
      systemPrompt: "Sys",
      messages: [
        {
          role: "user",
          content: "Inspect UI mockup",
          attachments: [
            {
              id: "att-3",
              name: "mockup.webp",
              dataUrl: "data:image/webp;base64,UklGRg==",
            },
          ],
        },
      ],
    });

    expect(writeSpy).toHaveBeenCalledWith(
      expect.stringMatching(/attach-0\.webp$/),
      expect.any(Buffer)
    );
    expect(spawn).toHaveBeenCalledWith(
      expect.stringContaining("agy"),
      expect.arrayContaining(["--add-dir", expect.any(String)]),
      expect.objectContaining({ shell: false })
    );
    expect(res.content).toBe('{"reply":"AGY saw image"}');
    expect(rmSpy).toHaveBeenCalled();

    writeSpy.mockRestore();
    rmSpy.mockRestore();
  });

  test("parseAgyOutput extracts nested agy 1.5 result.response and step_update.text_delta", () => {
    const wrapped = JSON.stringify({
      type: "result",
      result: { response: '{"title":"Clean"}', sessionId: "abc" },
    });
    expect(parseAgyOutput(wrapped, false)).toBe('{"title":"Clean"}');

    const ndjson = [
      JSON.stringify({ step_update: { thought_delta: "Thinking..." } }),
      JSON.stringify({ step_update: { text_delta: '{"ok":' } }),
      JSON.stringify({ step_update: { text_delta: "true}" } }),
      JSON.stringify({ type: "result", result: { response: '{"ok":true}' } }),
    ].join("\n");
    expect(parseAgyOutput(ndjson, true)).toBe('{"ok":true}');
  });

  test("runAntigravityCli writes prompt.txt fallback when prompt exceeds 24KB", async () => {
    const writeSpy = jest.spyOn(fs, "writeFile").mockResolvedValue(undefined);
    const rmSpy = jest.spyOn(fs, "rm").mockResolvedValue(undefined);
    const child = createMockChild({
      stdoutChunks: [JSON.stringify({ result: { response: '{"title":"Large Deck","slides":[]}' } })],
    });
    spawn.mockReturnValue(child);

    const hugePrompt = "A".repeat(25000);
    const res = await runAntigravityCli({
      systemPrompt: "Sys",
      messages: [{ role: "user", content: hugePrompt }],
      model: "gemini-4-hydrogen-low",
    });

    expect(writeSpy).toHaveBeenCalledWith(
      expect.stringMatching(/prompt\.txt$/),
      expect.stringContaining(hugePrompt),
      "utf8"
    );
    const spawnArgs = spawn.mock.calls[0][1];
    const pIndex = spawnArgs.indexOf("-p");
    expect(spawnArgs[pIndex + 1]).toContain("prompt.txt");
    expect(spawnArgs[pIndex + 1].length).toBeLessThan(500);
    expect(spawnArgs).toEqual(expect.arrayContaining(["--add-dir", expect.any(String)]));
    expect(res.content).toBe('{"title":"Large Deck","slides":[]}');

    writeSpy.mockRestore();
    rmSpy.mockRestore();
  });

  test("runClaudeCli fails fast on repeated HTTP 503 api_retry stream events", async () => {
    const origBase = process.env.ANTHROPIC_BASE_URL;
    process.env.ANTHROPIC_BASE_URL = "https://agentrouter.org";

    const child = createMockChild({ autoClose: false });
    spawn.mockReturnValue(child);

    const promise = runClaudeCli({
      systemPrompt: "Sys",
      messages: [{ role: "user", content: "Hello" }],
    });

    process.nextTick(() => {
      child.stdout.emit(
        "data",
        Buffer.from(
          JSON.stringify({
            type: "system",
            subtype: "api_retry",
            attempt: 1,
            max_retries: 10,
            error_status: 503,
            error: "server_error",
          }) + "\n"
        )
      );
      child.stdout.emit(
        "data",
        Buffer.from(
          JSON.stringify({
            type: "system",
            subtype: "api_retry",
            attempt: 2,
            max_retries: 10,
            error_status: 503,
            error: "server_error",
          }) + "\n"
        )
      );
    });

    await expect(promise).rejects.toMatchObject({
      status: 502,
      code: "CLI_EXEC_FAILED",
      message: expect.stringContaining("HTTP 503 server_error (https://agentrouter.org)"),
    });
    expect(child.kill).toHaveBeenCalled();

    if (origBase === undefined) delete process.env.ANTHROPIC_BASE_URL;
    else process.env.ANTHROPIC_BASE_URL = origBase;
  });

  test("parseOpencodeOutput extracts part.text events and runOpencodeCli handles invocation & credential failure", async () => {
    const ndjson = [
      JSON.stringify({ type: "step_start" }),
      JSON.stringify({ type: "text", part: { text: "OK" } }),
      JSON.stringify({ type: "text", part: { text: "!" } }),
    ].join("\n");
    expect(parseOpencodeOutput(ndjson)).toBe("OK!");

    const child = createMockChild({ stdoutChunks: [ndjson] });
    spawn.mockReturnValue(child);
    const res = await runOpencodeCli({
      systemPrompt: "Sys",
      messages: [{ role: "user", content: "Reply OK" }],
      model: "opencode/big-pickle",
    });

    expect(spawn).toHaveBeenCalledWith(
      expect.stringContaining("opencode"),
      expect.arrayContaining(["run", "--pure", "--format", "json", "-m", "opencode/big-pickle"]),
      expect.objectContaining({ shell: false })
    );
    expect(res.content).toBe("OK!");
    expect(res.provider).toBe("opencode-cli");

    const errChild = createMockChild({ autoClose: false });
    spawn.mockImplementationOnce(() => {
      setTimeout(() => {
        errChild.stderr.emit(
          "data",
          Buffer.from('level=ERROR service=llm error.error="Invalid credential"\n')
        );
      }, 10);
      return errChild;
    });
    const errPromise = runOpencodeCli({
      systemPrompt: "Sys",
      messages: [{ role: "user", content: "Fail" }],
      model: "opencode-go/claude-sonnet-4-6",
    });
    await expect(errPromise).rejects.toMatchObject({
      status: 401,
      code: "CLI_AUTH_REQUIRED",
    });
  });
});
