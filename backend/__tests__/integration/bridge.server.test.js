import request from "supertest";

jest.mock("../../src/services/llm/providerDiscovery.service.js", () => ({
  clearDiscoveryCache: jest.fn(),
  isLocalCliExecutionAllowed: jest.fn((override) =>
    typeof override === "boolean" ? override : true
  ),
  discoverProviders: jest.fn().mockResolvedValue({
    localCliEnabled: true,
    providers: [{ id: "codex-cli", installed: true, authenticated: true }],
  }),
}));

describe("slideos-bridge server", () => {
  const origToken = process.env.SLIDEOS_BRIDGE_TOKEN;
  let server;

  beforeAll(async () => {
    process.env.SLIDEOS_BRIDGE_TOKEN = "slideos_test_bridge_token";
    const mod = await import("../../../bridge/app.js");
    server = mod.createBridgeServer();
  });

  afterAll(async () => {
    if (origToken === undefined) delete process.env.SLIDEOS_BRIDGE_TOKEN;
    else process.env.SLIDEOS_BRIDGE_TOKEN = origToken;
    if (server?.listening) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test("GET /health sets PNA headers and signals token requirement for remote origins", async () => {
    const res = await request(server)
      .get("/health")
      .set("Origin", "https://slide-os.vercel.app");

    expect(res.status).toBe(200);
    expect(res.headers["access-control-allow-origin"]).toBe("https://slide-os.vercel.app");
    expect(res.headers["access-control-allow-private-network"]).toBe("true");
    expect(res.body.ok).toBe(true);
    expect(res.body.requiresToken).toBe(true);
  });

  test("rejects unauthenticated remote-origin requests and accepts valid pairing token", async () => {
    const denied = await request(server)
      .get("/v1/providers")
      .set("Origin", "https://slide-os.vercel.app");

    expect(denied.status).toBe(401);
    expect(denied.body.code).toBe("BRIDGE_TOKEN_REQUIRED");

    const allowed = await request(server)
      .get("/v1/providers")
      .set("Origin", "https://slide-os.vercel.app")
      .set("X-SlideOS-Bridge-Token", "slideos_test_bridge_token");

    expect(allowed.status).toBe(200);
    expect(allowed.body.success).toBe(true);
    expect(allowed.body.data.localCliEnabled).toBe(true);
  });
});
