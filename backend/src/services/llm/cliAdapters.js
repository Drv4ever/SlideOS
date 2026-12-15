import { execFile, spawn } from "child_process";
import fs from "fs/promises";
import os from "os";
import path from "path";
import crypto from "crypto";

const DEFAULT_CLI_TIMEOUT_MS = 120000;
const BINARY_CACHE_TTL_MS = 30000;
const binaryCache = new Map();

function execFileAsync(cmd, args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { windowsHide: true, ...options }, (err, stdout, stderr) => {
      if (err) {
        err.stdout = stdout;
        err.stderr = stderr;
        return reject(err);
      }
      return resolve({ stdout: String(stdout || ""), stderr: String(stderr || "") });
    });
  });
}

/**
 * Unwrap Windows npm .cmd shims to the underlying Node.js script when possible
 * so child processes always spawn with `shell: false`, avoiding cmd.exe 8191-char
 * limits and EINVAL errors on .cmd paths.
 */
async function unwrapWindowsCmdShim(resolvedPath) {
  if (process.platform !== "win32" || !/\.(cmd|bat)$/i.test(resolvedPath)) {
    return { execPath: resolvedPath, prefixArgs: [], useShell: false };
  }

  try {
    const content = await fs.readFile(resolvedPath, "utf8");
    const jsMatch = content.match(/"?(?:%~dp0|%dp0%)[\\/]([^"\r\n]+\.(?:js|mjs|cjs))"?/i);
    if (jsMatch?.[1]) {
      const targetScript = path.resolve(path.dirname(resolvedPath), jsMatch[1]);
      await fs.access(targetScript);
      return { execPath: process.execPath, prefixArgs: [targetScript], useShell: false };
    }

    const exeMatch = content.match(/"?(?:%~dp0|%dp0%)[\\/]([^"\r\n]+\.exe)"?/i);
    if (exeMatch?.[1]) {
      const targetExe = path.resolve(path.dirname(resolvedPath), exeMatch[1]);
      await fs.access(targetExe);
      return { execPath: targetExe, prefixArgs: [], useShell: false };
    }
  } catch {
    // Fall through to ComSpec fallback only if target cannot be resolved
  }

  return {
    execPath: process.env.ComSpec || "cmd.exe",
    prefixArgs: ["/d", "/s", "/c", resolvedPath],
    useShell: false,
  };
}

/**
 * Resolve an executable on PATH (and standard user CLI dirs) without shell interpolation.
 */
export async function resolveBinaryCommand(command, { forceRefresh = false } = {}) {
  if (!/^[a-zA-Z0-9._-]+$/.test(command)) {
    throw new Error(`Invalid CLI binary name: ${command}`);
  }

  const cached = binaryCache.get(command);
  if (!forceRefresh && cached && Date.now() - cached.checkedAt < BINARY_CACHE_TTL_MS) {
    return cached.value;
  }

  const locator = process.platform === "win32" ? "where.exe" : "which";
  let value = null;

  try {
    const { stdout } = await execFileAsync(locator, [command], { timeout: 3000 });
    const candidates = stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (candidates.length > 0) {
      // Prefer .exe over .cmd/.ps1 on Windows when multiple shims exist
      const preferred =
        candidates.find((c) => /\.exe$/i.test(c)) ||
        candidates.find((c) => /\.(cmd|bat)$/i.test(c)) ||
        candidates[0];
      const launch = await unwrapWindowsCmdShim(preferred);
      value = { found: true, rawPath: preferred, ...launch };
    }
  } catch {
    const fallbackDirs = [
      path.join(os.homedir(), ".local", "bin"),
      path.join(os.homedir(), ".antigravity", "bin"),
    ];
    const exts = process.platform === "win32" ? [".exe", ".cmd", ""] : [""];
    for (const dir of fallbackDirs) {
      if (value) break;
      for (const ext of exts) {
        const candidate = path.join(dir, `${command}${ext}`);
        try {
          await fs.access(candidate);
          const launch = await unwrapWindowsCmdShim(candidate);
          value = { found: true, rawPath: candidate, ...launch };
          break;
        } catch {
          // Continue probing
        }
      }
    }
  }

  binaryCache.set(command, { checkedAt: Date.now(), value });
  return value;
}

export function clearBinaryCache() {
  binaryCache.clear();
}

export function killChildProcessTree(child) {
  if (!child || child.killed) return;
  try {
    child.kill("SIGTERM");
  } catch {
    // Ignore kill race
  }

  if (process.platform === "win32" && child.pid) {
    execFile("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true }, () => {});
  }
}

/**
 * Check whether a schema can be passed to OpenAI Codex `--output-schema`.
 * OpenAI strict structured outputs reject open-ended `{ type: "object" }`
 * nodes that do not declare static `properties`.
 */
export function isCodexStrictSchemaSupported(schema) {
  if (!schema || typeof schema !== "object") return false;
  if (Array.isArray(schema)) return schema.every(isCodexStrictSchemaSupported);

  if (schema.type === "object" || schema.properties) {
    if (!schema.properties || Object.keys(schema.properties).length === 0) {
      return false;
    }
    return Object.values(schema.properties).every(isCodexStrictSchemaSupported);
  }
  if (schema.items) {
    return isCodexStrictSchemaSupported(schema.items);
  }
  return true;
}

/**
 * Recursively enforce `additionalProperties: false` and include every property
 * key in `required` (allowing `null` on originally optional properties) as
 * required by OpenAI Codex `--output-schema`.
 */
export function ensureCodexStrictSchema(schema) {
  if (!schema || typeof schema !== "object") return schema;
  if (Array.isArray(schema)) return schema.map(ensureCodexStrictSchema);

  const clone = { ...schema };
  if (clone.type === "object" || clone.properties) {
    clone.type = "object";
    clone.additionalProperties = false;
    const origRequired = new Set(Array.isArray(clone.required) ? clone.required : []);
    if (clone.properties && typeof clone.properties === "object") {
      const nextProps = {};
      for (const [k, v] of Object.entries(clone.properties)) {
        const transformed = ensureCodexStrictSchema(v);
        if (!origRequired.has(k) && transformed && typeof transformed === "object" && transformed.type) {
          if (Array.isArray(transformed.type)) {
            if (!transformed.type.includes("null")) {
              transformed.type = [...transformed.type, "null"];
            }
          } else if (transformed.type !== "null") {
            transformed.type = [transformed.type, "null"];
          }
        }
        nextProps[k] = transformed;
      }
      clone.properties = nextProps;
      clone.required = Object.keys(nextProps);
    }
  }
  if (clone.items) {
    clone.items = ensureCodexStrictSchema(clone.items);
  }
  return clone;
}

function buildCombinedPrompt(systemPrompt, messages = []) {
  const sections = [];
  if (systemPrompt) {
    sections.push(`SYSTEM INSTRUCTIONS:\n${systemPrompt}`);
  }

  if (Array.isArray(messages) && messages.length > 0) {
    if (messages.length === 1 && messages[0].role === "user") {
      sections.push(String(messages[0].content || ""));
    } else {
      const historyText = messages
        .map((m) => `[${String(m.role || "user").toUpperCase()}]\n${String(m.content || "")}`)
        .join("\n\n");
      sections.push(`CONVERSATION:\n${historyText}`);
    }
  }

  return sections.join("\n\n");
}

function createTempDir() {
  const suffix = crypto.randomBytes(6).toString("hex");
  return fs.mkdtemp(path.join(os.tmpdir(), `slideos-cli-${suffix}-`));
}

function collectMessageAttachments(messages = []) {
  const collected = [];
  const seen = new Set();
  for (const msg of messages) {
    if (!Array.isArray(msg?.attachments)) continue;
    for (const att of msg.attachments) {
      if (!att || typeof att.dataUrl !== "string") continue;
      const match = att.dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i);
      if (!match) continue;
      const key = att.id || att.dataUrl.slice(0, 64);
      if (seen.has(key)) continue;
      seen.add(key);
      let mediaType = match[1].toLowerCase();
      if (mediaType === "image/jpg") mediaType = "image/jpeg";
      const ext = mediaType.split("/")[1]?.replace("jpeg", "jpg") || "png";
      collected.push({
        id: att.id || `img-${collected.length}`,
        name: att.name || `image-${collected.length}.${ext}`,
        mediaType,
        ext,
        base64Data: match[2].replace(/\s+/g, ""),
      });
    }
  }
  return collected.slice(0, 5);
}

async function writeAttachmentsToTempDir(tempDir, attachments = []) {
  const written = [];
  for (let i = 0; i < attachments.length; i++) {
    const att = attachments[i];
    const filePath = path.join(tempDir, `attach-${i}.${att.ext}`);
    await fs.writeFile(filePath, Buffer.from(att.base64Data, "base64"));
    written.push({ ...att, filePath });
  }
  return written;
}

function safeJsonParse(line) {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

/**
 * Spawn a resolved CLI binary with AbortSignal cancellation, timeout protection,
 * optional stdin input, and NDJSON line streaming.
 */
export async function runSpawnedCli({
  command,
  args = [],
  stdinText = null,
  timeoutMs = DEFAULT_CLI_TIMEOUT_MS,
  signal = null,
  cwd = null,
  onStdoutLine = null,
  onStderrLine = null,
}) {
  if (signal?.aborted) {
    const err = new Error("Request cancelled by user.");
    err.name = "AbortError";
    throw err;
  }

  const resolved = await resolveBinaryCommand(command);
  if (!resolved?.found) {
    const err = new Error(
      `CLI "${command}" was not found on this machine. Install it or choose another provider.`
    );
    err.code = "CLI_NOT_INSTALLED";
    err.status = 400;
    throw err;
  }

  return new Promise((resolve, reject) => {
    const finalArgs = [...resolved.prefixArgs, ...args];
    const spawnOpts = {
      shell: false,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
      ...(cwd ? { cwd } : {}),
    };
    const child = spawn(resolved.execPath, finalArgs, spawnOpts);

    let stdout = "";
    let stderr = "";
    let lineBuffer = "";
    let errLineBuffer = "";
    let settled = false;

    const cleanup = () => {
      clearTimeout(timer);
      if (signal && onAbort) {
        signal.removeEventListener("abort", onAbort);
      }
    };

    const fail = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      killChildProcessTree(child);
      reject(err);
    };

    const onAbort = () => {
      const err = new Error("Generation aborted by user.");
      err.name = "AbortError";
      fail(err);
    };

    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
    }

    const timer = setTimeout(() => {
      const err = new Error(`${command} timed out after ${Math.round(timeoutMs / 1000)}s.`);
      err.status = 504;
      fail(err);
    }, timeoutMs);

    child.stdout?.on("data", (chunk) => {
      const text = chunk.toString("utf8");
      stdout += text;
      if (onStdoutLine) {
        lineBuffer += text;
        const lines = lineBuffer.split(/\r?\n/);
        lineBuffer = lines.pop() || "";
        for (const line of lines) {
          if (line.trim()) onStdoutLine(line.trim(), fail);
        }
      }
    });

    child.stderr?.on("data", (chunk) => {
      const text = chunk.toString("utf8");
      stderr += text;
      if (onStderrLine) {
        errLineBuffer += text;
        const lines = errLineBuffer.split(/\r?\n/);
        errLineBuffer = lines.pop() || "";
        for (const line of lines) {
          if (line.trim()) onStderrLine(line.trim(), fail);
        }
      }
    });

    child.on("error", (err) => {
      fail(new Error(`Failed to start ${command}: ${err.message}`));
    });

    child.on("close", (code) => {
      if (settled) return;
      if (onStdoutLine && lineBuffer.trim()) {
        onStdoutLine(lineBuffer.trim(), fail);
      }
      if (onStderrLine && errLineBuffer.trim()) {
        onStderrLine(errLineBuffer.trim(), fail);
      }
      if (settled) return;
      settled = true;
      cleanup();

      if (code !== 0) {
        const combinedErr = (stderr || stdout || `Exited with code ${code}`).trim();
        const isAuthError = /auth|login|sign in|unauthorized|credential|token|session/i.test(
          combinedErr
        );
        const err = new Error(
          isAuthError
            ? `${command} is not signed in (${combinedErr.slice(0, 180)}). Sign in via terminal and retry.`
            : `${command} failed (exit ${code}): ${combinedErr.slice(0, 300)}`
        );
        err.status = isAuthError ? 401 : 502;
        err.code = isAuthError ? "CLI_AUTH_REQUIRED" : "CLI_EXEC_FAILED";
        return reject(err);
      }

      return resolve({ stdout, stderr });
    });

    if (stdinText !== null && stdinText !== undefined) {
      child.stdin?.write(String(stdinText));
    }
    child.stdin?.end();
  });
}

export function extractTextFromCliPayload(payload) {
  if (!payload) return "";
  if (typeof payload === "string") return payload;
  if (typeof payload.structured_output === "object" && payload.structured_output !== null) {
    return JSON.stringify(payload.structured_output);
  }
  if (typeof payload.result === "string") return payload.result;
  if (typeof payload.result === "object" && payload.result !== null) {
    if (typeof payload.result.response === "string") return payload.result.response;
    if (typeof payload.result.text === "string") return payload.result.text;
    if (typeof payload.result.content === "string") return payload.result.content;
    return JSON.stringify(payload.result);
  }
  if (typeof payload.response === "string") return payload.response;
  if (typeof payload.text === "string") return payload.text;
  if (typeof payload.content === "string") return payload.content;
  if (Array.isArray(payload.message?.content)) {
    return payload.message.content.map((c) => c?.text || "").join("");
  }
  if (typeof payload.message?.content === "string") return payload.message.content;
  return "";
}

export function parseAgyOutput(stdout, isStream = false) {
  const trimmed = String(stdout || "").trim();
  if (!trimmed) return "";

  if (!isStream) {
    const parsed = safeJsonParse(trimmed);
    return parsed ? extractTextFromCliPayload(parsed) || trimmed : trimmed;
  }

  let finalText = "";
  let deltaText = "";
  for (const line of trimmed.split(/\r?\n/)) {
    const event = safeJsonParse(line);
    if (!event) continue;
    if (
      event.type === "result" ||
      event.event === "result" ||
      event.result ||
      event.structured_output
    ) {
      finalText = extractTextFromCliPayload(event) || finalText;
    } else if (typeof event.step_update?.text_delta === "string") {
      deltaText += event.step_update.text_delta;
    } else if (typeof event.delta === "string") {
      deltaText += event.delta;
    } else if (event.type === "assistant" && event.message) {
      finalText = extractTextFromCliPayload(event) || finalText;
    }
  }
  return finalText || deltaText || trimmed;
}

export function parseCodexOutput(stdout, fileOutput = "") {
  const fileTrimmed = String(fileOutput || "").trim();
  if (fileTrimmed) return fileTrimmed;

  let lastMessage = "";
  for (const line of String(stdout || "").split(/\r?\n/)) {
    const event = safeJsonParse(line);
    if (!event) continue;
    if (event.type === "item.completed" && event.item?.type === "agent_message" && event.item?.text) {
      lastMessage = event.item.text;
    } else if (typeof event.message === "string") {
      lastMessage = event.message;
    } else if (typeof event.result === "string") {
      lastMessage = event.result;
    }
  }
  return lastMessage || String(stdout || "").trim();
}

export function parseClaudeOutput(stdout, isStream = false) {
  const trimmed = String(stdout || "").trim();
  if (!trimmed) return "";

  if (!isStream) {
    const parsed = safeJsonParse(trimmed);
    if (parsed) {
      return extractTextFromCliPayload(parsed) || trimmed;
    }
    return trimmed;
  }

  let finalText = "";
  let deltaText = "";
  for (const line of trimmed.split(/\r?\n/)) {
    const event = safeJsonParse(line);
    if (!event) continue;
    if (event.structured_output) {
      return JSON.stringify(event.structured_output);
    }
    if (event.type === "result" || event.result) {
      finalText = extractTextFromCliPayload(event) || finalText;
    } else if (event.type === "content_block_delta" && typeof event.delta?.text === "string") {
      deltaText += event.delta.text;
    } else if (event.type === "assistant" && event.message) {
      finalText = extractTextFromCliPayload(event) || finalText;
    }
  }
  return finalText || deltaText || trimmed;
}

export function parseOpencodeOutput(stdout) {
  const trimmed = String(stdout || "").trim();
  if (!trimmed) return "";

  let textOut = "";
  for (const line of trimmed.split(/\r?\n/)) {
    const ev = safeJsonParse(line);
    if (!ev) continue;
    if (ev.type === "text" && typeof ev.part?.text === "string") {
      textOut += ev.part.text;
    } else if (typeof ev.text === "string") {
      textOut += ev.text;
    } else if (ev.result || ev.response || ev.message) {
      textOut = extractTextFromCliPayload(ev) || textOut;
    }
  }
  return textOut.trim() || trimmed;
}

export async function runAntigravityCli({
  systemPrompt,
  messages,
  model,
  jsonSchema = null,
  stream = false,
  timeoutMs = DEFAULT_CLI_TIMEOUT_MS,
  signal = null,
  onEvent = null,
}) {
  const attachments = collectMessageAttachments(messages);
  const basePrompt = buildCombinedPrompt(systemPrompt, messages);
  const promptTooLongForCmd = basePrompt.length > 24000;
  const needsTemp = Boolean(jsonSchema || attachments.length > 0 || promptTooLongForCmd);
  const tempDir = needsTemp ? await createTempDir() : null;

  try {
    const writtenImages = tempDir && attachments.length > 0
      ? await writeAttachmentsToTempDir(tempDir, attachments)
      : [];
    const imageLines = writtenImages.map(
      (img) => `[Attached Image "${img.name}" (id=${img.id}) at file: ${img.filePath}]`
    );
    const combinedPrompt = imageLines.length
      ? `${basePrompt}\n\nATTACHED IMAGE FILES:\n${imageLines.join("\n")}`
      : basePrompt;

    let cliPrompt = combinedPrompt;
    let addedTempDir = writtenImages.length > 0;
    if (combinedPrompt.length > 24000 && tempDir) {
      const promptPath = path.join(tempDir, "prompt.txt");
      await fs.writeFile(promptPath, combinedPrompt, "utf8");
      cliPrompt = `Read "${promptPath}" and follow every instruction inside it exactly.`;
      addedTempDir = true;
    }

    const args = ["-p", cliPrompt, "--output-format", stream ? "stream-json" : "json"];
    if (model && model !== "default" && model !== "auto") {
      args.push("--model", model);
    }
    if (addedTempDir && tempDir) {
      args.push("--add-dir", tempDir);
    }
    if (jsonSchema && tempDir) {
      const schemaPath = path.join(tempDir, "schema.json");
      await fs.writeFile(schemaPath, JSON.stringify(jsonSchema, null, 2), "utf8");
      args.push("--json-schema", schemaPath);
    }

    onEvent?.({ type: "thinking", text: "Invoking signed-in Antigravity CLI (agy)..." });

    const { stdout } = await runSpawnedCli({
      command: "agy",
      args,
      timeoutMs,
      signal,
      onStdoutLine: stream
        ? (line, fail) => {
            const ev = safeJsonParse(line);
            if (!ev) return;
            const thoughtText =
              ev.step_update?.thought_delta || ev.step_update?.thought || ev.thought;
            const deltaText = ev.step_update?.text_delta || ev.delta;
            if (typeof thoughtText === "string" && thoughtText) {
              onEvent?.({ type: "thinking", text: thoughtText });
            }
            if (typeof deltaText === "string" && deltaText) {
              onEvent?.({ type: "delta", text: deltaText });
            }
            if (ev.event === "result" && ev.result?.status === "ERROR" && ev.result?.error) {
              const err = new Error(`agy failed: ${ev.result.error}`);
              err.status = 502;
              err.code = "CLI_EXEC_FAILED";
              fail?.(err);
            }
          }
        : null,
    });

    const content = parseAgyOutput(stdout, stream);
    return { content, model: model || "antigravity-default", provider: "antigravity-cli" };
  } finally {
    if (tempDir) {
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}

export async function runCodexCli({
  systemPrompt,
  messages,
  model,
  jsonSchema = null,
  timeoutMs = DEFAULT_CLI_TIMEOUT_MS,
  signal = null,
  onEvent = null,
}) {
  const combinedPrompt = buildCombinedPrompt(systemPrompt, messages);
  const attachments = collectMessageAttachments(messages);
  const tempDir = await createTempDir();

  try {
    const outPath = path.join(tempDir, "output.txt");
    const args = ["exec", "--json", "-o", outPath];
    const useStrictSchema = Boolean(jsonSchema && isCodexStrictSchemaSupported(jsonSchema));

    if (useStrictSchema) {
      const schemaPath = path.join(tempDir, "schema.json");
      const strictSchema = ensureCodexStrictSchema(jsonSchema);
      await fs.writeFile(schemaPath, JSON.stringify(strictSchema, null, 2), "utf8");
      args.push("--output-schema", schemaPath);
    }

    const writtenImages = attachments.length > 0
      ? await writeAttachmentsToTempDir(tempDir, attachments)
      : [];
    for (const img of writtenImages) {
      args.push("-i", img.filePath);
    }

    if (model && model !== "default" && model !== "auto") {
      args.push("--model", model);
    }

    // Pass `-` so Codex reads the entire prompt via stdin, bypassing Windows cmd length limits.
    args.push("-");

    const promptForCodex =
      jsonSchema && !useStrictSchema
        ? `${combinedPrompt}\n\nIMPORTANT: Output ONLY raw valid JSON matching the requested OUTPUT FORMAT. Do not wrap in markdown fences or include extra commentary.`
        : combinedPrompt;

    onEvent?.({ type: "thinking", text: "Invoking signed-in OpenAI Codex CLI..." });

    const { stdout } = await runSpawnedCli({
      command: "codex",
      args,
      stdinText: promptForCodex,
      timeoutMs,
      signal,
      onStdoutLine: (line) => {
        const ev = safeJsonParse(line);
        if (!ev) return;
        if (ev.type === "turn.started") {
          onEvent?.({ type: "thinking", text: "Codex is reasoning over your slides..." });
        } else if (ev.type === "item.completed" && ev.item?.type === "reasoning" && ev.item?.text) {
          onEvent?.({ type: "thinking", text: ev.item.text });
        }
      },
    });

    const fileOutput = await fs.readFile(outPath, "utf8").catch(() => "");
    const content = parseCodexOutput(stdout, fileOutput);
    return { content, model: model || "codex-default", provider: "codex-cli" };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function runClaudeCli({
  systemPrompt,
  messages,
  model,
  jsonSchema = null,
  stream = false,
  timeoutMs = DEFAULT_CLI_TIMEOUT_MS,
  signal = null,
  onEvent = null,
}) {
  const combinedPrompt = buildCombinedPrompt(systemPrompt, messages);
  const attachments = collectMessageAttachments(messages);
  const hasImages = attachments.length > 0;
  const useStreamJson = !hasImages;
  const args = ["-p", "--bare"];

  if (hasImages) {
    args.push("--input-format", "stream-json", "--output-format", "json");
  } else {
    args.push("--verbose", "--output-format", "stream-json");
  }

  if (jsonSchema) {
    args.push("--json-schema", JSON.stringify(jsonSchema));
  }
  if (model && model !== "default" && model !== "auto") {
    args.push("--model", model);
  }

  const stdinPayload = hasImages
    ? JSON.stringify({
        type: "user",
        message: {
          role: "user",
          content: [
            ...attachments.map((img) => ({
              type: "image",
              source: {
                type: "base64",
                media_type: img.mediaType,
                data: img.base64Data,
              },
            })),
            { type: "text", text: combinedPrompt },
          ],
        },
      })
    : combinedPrompt;

  onEvent?.({ type: "thinking", text: "Invoking signed-in Claude Code CLI..." });

  const { stdout } = await runSpawnedCli({
    command: "claude",
    args,
    stdinText: stdinPayload,
    timeoutMs,
    signal,
    onStdoutLine: useStreamJson
      ? (line, fail) => {
          const ev = safeJsonParse(line);
          if (!ev) return;
          if (ev.type === "system" && ev.subtype === "api_retry") {
            const status = Number(ev.error_status) || 503;
            const errType = ev.error || "server_error";
            onEvent?.({
              type: "thinking",
              text: `Claude upstream returned HTTP ${status} (${errType}), retrying (${ev.attempt}/${ev.max_retries || 10})...`,
            });
            if (Number(ev.attempt) >= 2 && (status >= 500 || status === 401 || status === 403)) {
              const baseHint = process.env.ANTHROPIC_BASE_URL
                ? ` (${process.env.ANTHROPIC_BASE_URL})`
                : "";
              const err = new Error(
                `Claude CLI upstream API error: HTTP ${status} ${errType}${baseHint}. Verify your Claude auth/endpoint or switch providers.`
              );
              err.status = status === 401 || status === 403 ? status : 502;
              err.code = status === 401 || status === 403 ? "CLI_AUTH_REQUIRED" : "CLI_EXEC_FAILED";
              fail?.(err);
            }
          } else if (stream && ev.type === "content_block_delta" && typeof ev.delta?.text === "string") {
            onEvent?.({ type: "delta", text: ev.delta.text });
          }
        }
      : null,
  });

  const content = parseClaudeOutput(stdout, useStreamJson);
  return { content, model: model || "claude-default", provider: "claude-cli" };
}

export async function runOpencodeCli({
  systemPrompt,
  messages,
  model,
  jsonSchema = null,
  timeoutMs = DEFAULT_CLI_TIMEOUT_MS,
  signal = null,
  onEvent = null,
}) {
  const combinedPrompt = buildCombinedPrompt(systemPrompt, messages);
  const attachments = collectMessageAttachments(messages);
  const tempDir = await createTempDir();

  try {
    const promptWithSchema = jsonSchema
      ? `${combinedPrompt}\n\nIMPORTANT: Output ONLY raw valid JSON matching the requested schema. No markdown fences.`
      : combinedPrompt;

    const args = ["run", "--pure", "--print-logs", "--log-level", "ERROR", "--format", "json"];
    if (model && model !== "default" && model !== "auto") {
      args.push("-m", model);
    }

    const writtenImages = attachments.length > 0
      ? await writeAttachmentsToTempDir(tempDir, attachments)
      : [];
    for (const img of writtenImages) {
      args.push("-f", img.filePath);
    }

    if (promptWithSchema.length > 16000) {
      const promptFile = path.join(tempDir, "prompt.txt");
      await fs.writeFile(promptFile, promptWithSchema, "utf8");
      args.push("-f", promptFile, "Follow every instruction in the attached prompt.txt file literally.");
    } else {
      args.push(promptWithSchema);
    }

    onEvent?.({ type: "thinking", text: "Invoking signed-in OpenCode CLI..." });

    const { stdout } = await runSpawnedCli({
      command: "opencode",
      args,
      cwd: tempDir,
      timeoutMs,
      signal,
      onStderrLine: (line, fail) => {
        if (/AI_APICallError|Invalid credential|Unauthorized|401|403/i.test(line)) {
          const isAuth = /Invalid credential|Unauthorized|401|403/i.test(line);
          const msgMatch = line.match(/error\.error="([^"]+)"/) || line.match(/message="([^"]+)"/);
          const err = new Error(`opencode failed: ${msgMatch?.[1] || line.slice(0, 220)}`);
          err.status = isAuth ? 401 : 502;
          err.code = isAuth ? "CLI_AUTH_REQUIRED" : "CLI_EXEC_FAILED";
          fail?.(err);
        }
      },
    });

    const content = parseOpencodeOutput(stdout);
    return { content, model: model || "opencode-default", provider: "opencode-cli" };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function runCliProvider(providerId, options) {
  if (providerId === "antigravity-cli" || providerId === "agy") {
    return runAntigravityCli(options);
  }
  if (providerId === "codex-cli" || providerId === "codex") {
    return runCodexCli(options);
  }
  if (providerId === "claude-cli" || providerId === "claude") {
    return runClaudeCli(options);
  }
  if (providerId === "opencode-cli" || providerId === "opencode") {
    return runOpencodeCli(options);
  }
  throw new Error(`Unsupported CLI provider: ${providerId}`);
}
