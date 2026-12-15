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

let inFlightList = null;

async function fetchWithTimeout(url, options = {}, externalSignal = null, timeoutMs = 25_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      throw new DOMException("Aborted", "AbortError");
    }
    externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

/**
 * Fetch installed local agents (`claude`, `codex`, `antigravity`, `opencode`),
 * their sign-in status, and their discovered models + reasoning efforts.
 */
export async function listLocalAgents(signal, { force = false } = {}) {
  if (!force && inFlightList && !signal) {
    return inFlightList;
  }

  const run = (async () => {
    const query = force ? "?refresh=1" : "";
    const bridge = getBridgeConfig();
    let backendReachable = false;
    let backendError = null;

    if (isLocalApiBase()) {
      try {
        const res = await fetchWithTimeout(
          `${API_BASE_URL}/local-agent${query}`,
          { headers: getAuthHeaders() },
          signal,
          25_000
        );
        if (res.ok) {
          const data = await res.json();
          backendReachable = true;
          if (data?.enabled) {
            return {
              ...data,
              viaBridge: false,
              needsBridge: false,
              backendOffline: false,
              error: null,
              bridge: { url: bridge.url, online: false },
            };
          }
        } else {
          backendError =
            res.status === 404
              ? "SlideOS backend returned 404 for /api/local-agent — restart the backend server to load local-agent routes."
              : `SlideOS backend returned HTTP ${res.status} for /api/local-agent.`;
        }
      } catch (err) {
        if (err?.name === "AbortError" && signal?.aborted) throw err;
        backendError =
          err?.name === "AbortError"
            ? `Local assistant scan timed out waiting for ${API_BASE_URL}.`
            : `Cannot reach SlideOS backend at ${API_BASE_URL}. Make sure the backend server is running.`;
      }
    }

    const health = await probeBridgeHealth(bridge.url);
    if (!health.online) {
      return {
        enabled: false,
        agents: [],
        viaBridge: false,
        needsBridge: !isLocalApiBase() || !backendReachable,
        backendOffline: isLocalApiBase() && !backendReachable,
        error:
          backendError ||
          (isLocalApiBase()
            ? "Local assistant host is offline. Start your SlideOS backend or run slideos-bridge on port 11435."
            : `Local bridge (${bridge.url}) is offline. Run \`node bridge/server.js\` on your PC.`),
        bridge: {
          url: bridge.url,
          online: false,
          requiresToken: health.requiresToken,
          authError: null,
        },
      };
    }

    try {
      const res = await fetchWithTimeout(
        `${bridge.url}/v1/local-agent${query}`,
        { headers: getBridgeHeaders(bridge) },
        signal,
        25_000
      );
      if (res.status === 401) {
        return {
          enabled: false,
          agents: [],
          viaBridge: true,
          needsBridge: true,
          backendOffline: false,
          error: "Local PC bridge requires a valid pairing token.",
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
          backendOffline: false,
          error: `Local bridge returned HTTP ${res.status}.`,
          bridge: { url: bridge.url, online: true, requiresToken: health.requiresToken, authError: null },
        };
      }
      const data = await res.json();
      return {
        ...data,
        viaBridge: true,
        needsBridge: false,
        backendOffline: false,
        error: null,
        bridge: { url: bridge.url, online: true, requiresToken: health.requiresToken, authError: null },
      };
    } catch (err) {
      if (err?.name === "AbortError" && signal?.aborted) throw err;
      return {
        enabled: false,
        agents: [],
        viaBridge: false,
        needsBridge: true,
        backendOffline: isLocalApiBase() && !backendReachable,
        error: backendError || `Failed to connect to local bridge (${bridge.url}).`,
        bridge: { url: bridge.url, online: false, requiresToken: false, authError: null },
      };
    }
  })();

  if (!force && !signal) {
    inFlightList = run.finally(() => {
      if (inFlightList === run) inFlightList = null;
    });
    return inFlightList;
  }

  return run;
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
