import {
  LOCAL_AGENT_IDS,
  LOCAL_AGENT_RUN_REQUEST_SCHEMA,
  LOCAL_AGENT_SETUP_REQUEST_SCHEMA,
} from "../services/local-agent/contracts.js";
import { sharedLocalAgentHost } from "../services/local-agent/localAgentHost.js";

function startNdjsonStream(res) {
  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  let closed = false;
  const abortController = new AbortController();

  res.on("close", () => {
    if (!res.writableEnded) {
      closed = true;
      abortController.abort();
    }
  });

  const writeEvent = (ev) => {
    if (closed || res.writableEnded) return;
    res.write(`${JSON.stringify(ev)}\n`);
  };

  const endStream = () => {
    if (!closed && !res.writableEnded) {
      res.end();
    }
  };

  return {
    signal: abortController.signal,
    writeEvent,
    endStream,
  };
}

function formatZodError(err) {
  const first = err?.issues?.[0];
  if (!first) return "Invalid request payload.";
  const pathStr = first.path?.length ? `${first.path.join(".")}: ` : "";
  return `${pathStr}${first.message}`;
}

export async function handleListLocalAgents(req, res, { allowLocalCli = null, host = sharedLocalAgentHost } = {}) {
  try {
    const force = req.query?.refresh === "1" || req.query?.refresh === "true";
    const data = await host.list({ force, allowLocalCli });
    return res.status(200).json(data);
  } catch (error) {
    return res.status(500).json({
      enabled: false,
      agents: [],
      error: error.message || "Failed to list local agents.",
    });
  }
}

export async function handleRunLocalAgent(
  req,
  res,
  { body = req.body, allowLocalCli = null, host = sharedLocalAgentHost } = {}
) {
  const parsed = LOCAL_AGENT_RUN_REQUEST_SCHEMA.safeParse(body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      error: formatZodError(parsed.error),
    });
  }

  if (!host.isEnabled(allowLocalCli)) {
    return res.status(403).json({
      success: false,
      code: "BRIDGE_REQUIRED",
      error: "Local agents cannot run on a remote server. Start slideos-bridge on your PC.",
    });
  }

  const stream = startNdjsonStream(res);
  try {
    await host.run({
      request: parsed.data,
      allowLocalCli,
      signal: stream.signal,
      onEvent: stream.writeEvent,
    });
    stream.endStream();
  } catch (error) {
    stream.writeEvent({
      type: "done",
      ok: false,
      error: error.message || "Local agent run failed.",
    });
    stream.endStream();
  }
}

export async function handleCancelLocalAgentRun(req, res, { sessionId = req.params?.sessionId, host = sharedLocalAgentHost } = {}) {
  if (!sessionId) {
    return res.status(400).json({ success: false, error: "Missing sessionId." });
  }
  const cancelled = host.cancelRun(String(sessionId));
  return res.status(200).json({ success: true, cancelled });
}

export async function handleSetupLocalAgent(
  req,
  res,
  { body = req.body, allowLocalCli = null, host = sharedLocalAgentHost } = {}
) {
  const parsed = LOCAL_AGENT_SETUP_REQUEST_SCHEMA.safeParse(body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      error: formatZodError(parsed.error),
    });
  }

  if (!host.isEnabled(allowLocalCli)) {
    return res.status(403).json({
      success: false,
      code: "BRIDGE_REQUIRED",
      error: "Local agent setup cannot run on a remote server. Start slideos-bridge on your PC.",
    });
  }

  const stream = startNdjsonStream(res);
  try {
    await host.setup({
      agent: parsed.data.agent,
      action: parsed.data.action,
      allowLocalCli,
      signal: stream.signal,
      onEvent: stream.writeEvent,
    });
    stream.endStream();
  } catch (error) {
    stream.writeEvent({
      type: "done",
      ok: false,
      error: error.message || "Local agent setup failed.",
    });
    stream.endStream();
  }
}

export async function handleCancelLocalAgentSetup(req, res, { agent = req.params?.agent, host = sharedLocalAgentHost } = {}) {
  if (!agent || !LOCAL_AGENT_IDS.includes(agent)) {
    return res.status(400).json({ success: false, error: "Unknown local agent." });
  }
  const cancelled = host.cancelSetup(agent);
  return res.status(200).json({ success: true, cancelled });
}
