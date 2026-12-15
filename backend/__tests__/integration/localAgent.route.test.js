import express from "express";
import request from "supertest";

jest.mock("../../src/services/local-agent/localAgentHost.js", () => {
  const host = {
    isEnabled: jest.fn(() => true),
    list: jest.fn().mockResolvedValue({
      enabled: true,
      agents: [
        {
          id: "claude",
          name: "Claude",
          available: true,
          signedIn: true,
          models: [{ id: "default", label: "Default", description: "" }],
        },
      ],
    }),
    run: jest.fn(async ({ onEvent }) => {
      onEvent({ type: "session", id: "sess-1" });
      onEvent({ type: "tool", id: "t1", name: "slideos_audit_deck" });
      onEvent({ type: "tool-result", id: "t1", ok: true });
      onEvent({
        type: "slide-ops",
        ops: [{ type: "change_layout", params: { slideIndex: 0, layout: "timeline" } }],
      });
      onEvent({ type: "text", text: "Converted Slide 1 to a timeline." });
      onEvent({ type: "done", ok: true });
    }),
    cancelRun: jest.fn(() => true),
    setup: jest.fn(async ({ onEvent }) => {
      onEvent({ type: "log", text: "Installing..." });
      onEvent({ type: "link", url: "https://example.com/oauth" });
      onEvent({ type: "done", ok: true });
    }),
    cancelSetup: jest.fn(() => true),
  };
  return {
    sharedLocalAgentHost: host,
    LocalAgentHost: jest.fn(() => host),
  };
});

import { sharedLocalAgentHost as mockHost } from "../../src/services/local-agent/localAgentHost.js";

import {
  handleCancelLocalAgentRun,
  handleCancelLocalAgentSetup,
  handleListLocalAgents,
  handleRunLocalAgent,
  handleSetupLocalAgent,
} from "../../src/controllers/localAgent.controller.js";

describe("localAgent routes & bridge endpoints", () => {
  let app;
  let bridgeServer;

  beforeAll(async () => {
    app = express();
    app.use(express.json());
    app.get("/api/local-agent", (req, res) => handleListLocalAgents(req, res));
    app.post("/api/local-agent/runs", (req, res) => handleRunLocalAgent(req, res));
    app.post("/api/local-agent/runs/:sessionId/cancel", (req, res) =>
      handleCancelLocalAgentRun(req, res)
    );
    app.post("/api/local-agent/setup", (req, res) => handleSetupLocalAgent(req, res));
    app.post("/api/local-agent/setup/:agent/cancel", (req, res) =>
      handleCancelLocalAgentSetup(req, res)
    );

    process.env.SLIDEOS_BRIDGE_TOKEN = "slideos_local_agent_test_tok";
    const bridgeMod = await import("../../../bridge/app.js");
    bridgeServer = bridgeMod.createBridgeServer();
  });

  afterAll(async () => {
    delete process.env.SLIDEOS_BRIDGE_TOKEN;
    if (bridgeServer?.listening) {
      await new Promise((resolve) => bridgeServer.close(resolve));
    }
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockHost.isEnabled.mockReturnValue(true);
  });

  test("GET /api/local-agent returns discovered local agents", async () => {
    const res = await request(app).get("/api/local-agent");
    expect(res.status).toBe(200);
    expect(res.body.enabled).toBe(true);
    expect(res.body.agents[0].id).toBe("claude");
  });

  test("POST /api/local-agent/runs streams NDJSON events and validates payloads", async () => {
    const bad = await request(app).post("/api/local-agent/runs").send({ agent: "invalid" });
    expect(bad.status).toBe(400);

    const res = await request(app)
      .post("/api/local-agent/runs")
      .send({
        agent: "claude",
        sessionId: "run-123",
        prompt: "Convert slide 1 to timeline",
        deck: { title: "Demo", slides: [{ id: "s1", heading: "Intro", content: ["Hi"] }] },
      });

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("application/x-ndjson");
    const events = res.text
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    expect(events.map((e) => e.type)).toEqual([
      "session",
      "tool",
      "tool-result",
      "slide-ops",
      "text",
      "done",
    ]);
  });

  test("POST /api/local-agent/runs returns 403 BRIDGE_REQUIRED when local CLI disabled", async () => {
    mockHost.isEnabled.mockReturnValue(false);
    const res = await request(app)
      .post("/api/local-agent/runs")
      .send({ agent: "claude", sessionId: "run-1", prompt: "Hi" });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("BRIDGE_REQUIRED");
  });

  test("POST /api/local-agent/setup streams install/login NDJSON logs and OAuth link", async () => {
    const res = await request(app)
      .post("/api/local-agent/setup")
      .send({ agent: "codex", action: "login" });

    expect(res.status).toBe(200);
    const events = res.text
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l));
    expect(events).toEqual([
      { type: "log", text: "Installing..." },
      { type: "link", url: "https://example.com/oauth" },
      { type: "done", ok: true },
    ]);

    const cancelRun = await request(app).post("/api/local-agent/runs/run-123/cancel");
    expect(cancelRun.status).toBe(200);
    expect(cancelRun.body.cancelled).toBe(true);

    const cancelSetup = await request(app).post("/api/local-agent/setup/codex/cancel");
    expect(cancelSetup.status).toBe(200);
    expect(cancelSetup.body.cancelled).toBe(true);
  });

  test("slideos-bridge /v1/local-agent enforces token for remote origins and streams runs", async () => {
    const denied = await request(bridgeServer)
      .get("/v1/local-agent")
      .set("Origin", "https://slide-os.vercel.app");
    expect(denied.status).toBe(401);

    const listRes = await request(bridgeServer)
      .get("/v1/local-agent")
      .set("Origin", "https://slide-os.vercel.app")
      .set("X-SlideOS-Bridge-Token", "slideos_local_agent_test_tok");
    expect(listRes.status).toBe(200);
    expect(listRes.body.enabled).toBe(true);

    const runRes = await request(bridgeServer)
      .post("/v1/local-agent/runs")
      .set("Origin", "https://slide-os.vercel.app")
      .set("X-SlideOS-Bridge-Token", "slideos_local_agent_test_tok")
      .send({ agent: "antigravity", sessionId: "bridge-run-1", prompt: "Audit deck" });
    expect(runRes.status).toBe(200);
    expect(runRes.text).toContain('"type":"done"');
  });
});
