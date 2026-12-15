import {
  getAuthHeaders,
  getBridgeConfig,
  getBridgeHeaders,
  isLocalApiBase,
  probeBridgeHealth,
} from "../../services/providerService";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";

/**
 * Splits streamed NDJSON text into complete lines, retaining any partial trailing line.
 */
export function createLineSplitter() {
  let pending = "";
  return {
    push(chunk) {
      const parts = (pending + chunk).split(/\r?\n/);
      pending = parts.pop() ?? "";
      return parts.filter((line) => line.trim());
    },
    end() {
      const rest = pending.trim();
      pending = "";
      return rest ? [rest] : [];
    },
  };
}

function parseEvent(line) {
  try {
    const parsed = JSON.parse(line);
    return typeof parsed?.type === "string" ? parsed : undefined;
  } catch {
    return undefined;
  }
}

async function resolveTarget() {
  const bridge = getBridgeConfig();
  if (isLocalApiBase()) {
    return {
      mode: "backend",
      baseUrl: API_BASE_URL,
      prefix: "/local-agent",
      headers: getAuthHeaders(),
      bridge,
    };
  }

  const health = await probeBridgeHealth(bridge.url);
  if (health.online) {
    return {
      mode: "bridge",
      baseUrl: bridge.url,
      prefix: "/v1/local-agent",
      headers: getBridgeHeaders(bridge),
      bridge,
      health,
    };
  }

  return {
    mode: "offline-bridge",
    baseUrl: bridge.url,
    prefix: "/v1/local-agent",
    headers: getBridgeHeaders(bridge),
    bridge,
    health,
  };
}

/**
 * Fetch installed local agents (`claude`, `codex`, `antigravity`, `opencode`),
 * their sign-in status, and their discovered models + reasoning efforts.
 */
export async function listLocalAgents(signal, { force = false } = {}) {
  const query = force ? "?refresh=1" : "";
  const bridge = getBridgeConfig();

  if (isLocalApiBase()) {
    try {
      const res = await fetch(`${API_BASE_URL}/local-agent${query}`, {
        headers: getAuthHeaders(),
        ...(signal ? { signal } : {}),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.enabled) {
          return { ...data, viaBridge: false, bridge: { url: bridge.url, online: false } };
        }
      }
    } catch (err) {
      if (err?.name === "AbortError") throw err;
    }
  }

  const health = await probeBridgeHealth(bridge.url);
  if (!health.online) {
    return {
      enabled: false,
      agents: [],
      viaBridge: false,
      needsBridge: !isLocalApiBase(),
      bridge: {
        url: bridge.url,
        online: false,
        requiresToken: health.requiresToken,
        authError: null,
      },
    };
  }

  try {
    const res = await fetch(`${bridge.url}/v1/local-agent${query}`, {
      headers: getBridgeHeaders(bridge),
      ...(signal ? { signal } : {}),
    });
    if (res.status === 401) {
      return {
        enabled: false,
        agents: [],
        viaBridge: true,
        needsBridge: true,
        bridge: {
          url: bridge.url,
          online: true,
          requiresToken: true,
          authError: "Pairing token required",
        },
      };
    }
    if (!res.ok) {
      return {
        enabled: false,
        agents: [],
        viaBridge: true,
        needsBridge: true,
        bridge: { url: bridge.url, online: true, requiresToken: health.requiresToken, authError: null },
      };
    }
    const data = await res.json();
    return {
      ...data,
      viaBridge: true,
      needsBridge: false,
      bridge: { url: bridge.url, online: true, requiresToken: health.requiresToken, authError: null },
    };
  } catch (err) {
    if (err?.name === "AbortError") throw err;
    return {
      enabled: false,
      agents: [],
      viaBridge: false,
      needsBridge: !isLocalApiBase(),
      bridge: { url: bridge.url, online: false, requiresToken: false, authError: null },
    };
  }
}

async function streamNdjson(url, headers, body, onEvent, signal, onCancel) {
  const onAbort = () => {
    void onCancel?.().catch(() => {});
  };
  if (signal) {
    if (signal.aborted) onAbort();
    signal.addEventListener("abort", onAbort, { once: true });
  }

  try {
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      ...(signal ? { signal } : {}),
    });

    if (!response.ok || !response.body) {
      const errJson = await response.json().catch(() => ({}));
      throw new Error(errJson?.error || `Request failed (${response.status})`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    const splitter = createLineSplitter();

    for (;;) {
      const { done, value } = await reader.read();
      const lines = done
        ? splitter.end()
        : splitter.push(decoder.decode(value, { stream: true }));
      for (const line of lines) {
        const ev = parseEvent(line);
        if (ev) onEvent(ev);
      }
      if (done) return;
    }
  } finally {
    if (signal) signal.removeEventListener("abort", onAbort);
  }
}

export async function cancelLocalAgentRun(sessionId) {
  const target = await resolveTarget();
  if (target.mode === "offline-bridge") return;
  await fetch(`${target.baseUrl}${target.prefix}/runs/${encodeURIComponent(sessionId)}/cancel`, {
    method: "POST",
    headers: target.headers,
  }).catch(() => {});
}

export async function cancelLocalAgentSetup(agent) {
  const target = await resolveTarget();
  if (target.mode === "offline-bridge") return;
  await fetch(`${target.baseUrl}${target.prefix}/setup/${encodeURIComponent(agent)}/cancel`, {
    method: "POST",
    headers: target.headers,
  }).catch(() => {});
}

/**
 * Stream a single local-agent turn via NDJSON (`session`, `text`, `tool`,
 * `tool-result`, `slide-ops`, `done`).
 */
export async function runLocalAgent(request, onEvent, signal) {
  const target = await resolveTarget();
  if (target.mode === "offline-bridge") {
    throw new Error(
      `Local AI Bridge (${target.baseUrl}) is offline. Run "node bridge/server.js" on your PC and connect in Settings.`
    );
  }

  return streamNdjson(
    `${target.baseUrl}${target.prefix}/runs`,
    target.headers,
    request,
    onEvent,
    signal,
    () => cancelLocalAgentRun(request.sessionId)
  );
}

/**
 * Stream one-click install or sign-in setup output (`log`, `link`, `done`).
 */
export async function setupLocalAgent(request, onEvent, signal) {
  const target = await resolveTarget();
  if (target.mode === "offline-bridge") {
    throw new Error(
      `Local AI Bridge (${target.baseUrl}) is offline. Run "node bridge/server.js" on your PC first.`
    );
  }

  return streamNdjson(
    `${target.baseUrl}${target.prefix}/setup`,
    target.headers,
    request,
    onEvent,
    signal,
    () => cancelLocalAgentSetup(request.agent)
  );
}
