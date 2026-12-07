import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  discoverProviders,
  formatActiveEngineLabel,
  getBridgeConfig,
  resolveExecutionTarget,
  saveBridgeConfig,
  saveCustomModelConfig,
} from "../../services/providerService";

describe("providerService", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("formats active engine labels cleanly for Groq default and PC CLIs", () => {
    expect(formatActiveEngineLabel(null)).toEqual({
      label: "Groq Free",
      model: "gpt-oss-120b",
      isLocal: false,
    });

    expect(
      formatActiveEngineLabel({ provider: "antigravity-cli", model: "gemini-3-pro" })
    ).toEqual({
      label: "Antigravity",
      model: "gemini-3-pro",
      isLocal: true,
    });

    expect(formatActiveEngineLabel({ provider: "codex-cli", model: "default" })).toEqual({
      label: "Codex",
      model: "default",
      isLocal: true,
    });
  });

  it("routes explicit bridge configs to bridge URL with pairing token", () => {
    saveBridgeConfig({ url: "http://127.0.0.1:11435/", token: "slideos_test_tok" });
    const bridge = getBridgeConfig();
    expect(bridge).toEqual({ url: "http://127.0.0.1:11435", token: "slideos_test_tok" });

    const target = resolveExecutionTarget({
      provider: "codex-cli",
      useBridge: true,
    });
    expect(target.mode).toBe("bridge");
    expect(target.baseUrl).toBe("http://127.0.0.1:11435");
    expect(target.headers["X-SlideOS-Bridge-Token"]).toBe("slideos_test_tok");
  });

  it("dispatches slideos-model-config-changed on saveCustomModelConfig", () => {
    const listener = vi.fn();
    window.addEventListener("slideos-model-config-changed", listener);
    saveCustomModelConfig({ provider: "claude-cli", model: "sonnet" });
    expect(listener).toHaveBeenCalledTimes(1);
    window.removeEventListener("slideos-model-config-changed", listener);
  });

  it("merges backend discovery with live slideos-bridge providers", async () => {
    const fetchMock = vi.fn(async (url) => {
      if (String(url).includes("/providers/discover")) {
        return {
          ok: true,
          json: async () => ({
            data: {
              localCliEnabled: false,
              providers: [
                { id: "antigravity-cli", installed: false, requiresBridge: true },
                { id: "groq", installed: true, authenticated: true, hasServerKey: true },
              ],
            },
          }),
        };
      }
      if (String(url).endsWith("/health")) {
        return {
          ok: true,
          json: async () => ({ ok: true, requiresToken: true }),
        };
      }
      if (String(url).includes("/v1/providers")) {
        return {
          ok: true,
          json: async () => ({
            data: {
              localCliEnabled: true,
              providers: [
                {
                  id: "antigravity-cli",
                  installed: true,
                  authenticated: true,
                  models: ["default", "gemini-3-pro"],
                },
              ],
            },
          }),
        };
      }
      return { ok: false };
    });

    vi.stubGlobal("fetch", fetchMock);

    const result = await discoverProviders({ force: true });
    expect(result.bridge.online).toBe(true);
    const agy = result.providers.find((p) => p.id === "antigravity-cli");
    expect(agy.installed).toBe(true);
    expect(agy.authenticated).toBe(true);
    expect(agy.viaBridge).toBe(true);
  });
});
