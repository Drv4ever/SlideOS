jest.mock("../../src/services/llm/providerDiscovery.service.js", () => ({
  clearDiscoveryCache: jest.fn(),
  discoverProviders: jest.fn(),
}));

jest.mock("../../src/services/llm/llmRouter.service.js", () => ({
  testProviderConnection: jest.fn(),
}));

import { discoverProviders } from "../../src/services/llm/providerDiscovery.service.js";
import { testProviderConnection } from "../../src/services/llm/llmRouter.service.js";
import {
  getDiscoveredProviders,
  handleTestProvider,
} from "../../src/controllers/providers.controller.js";

describe("providers.controller", () => {
  let res;

  beforeEach(() => {
    jest.clearAllMocks();
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
  });

  test("getDiscoveredProviders returns discovered provider list", async () => {
    discoverProviders.mockResolvedValue({
      localCliEnabled: true,
      providers: [{ id: "antigravity-cli", installed: true, authenticated: true }],
    });

    await getDiscoveredProviders({ query: { refresh: "1" } }, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      data: expect.objectContaining({
        localCliEnabled: true,
        providers: expect.arrayContaining([
          expect.objectContaining({ id: "antigravity-cli", installed: true }),
        ]),
      }),
    });
  });

  test("handleTestProvider returns latency and status on success and error status on failure", async () => {
    testProviderConnection.mockResolvedValue({
      ok: true,
      latencyMs: 42,
      provider: "codex-cli",
      model: "gpt-5.4",
      reply: "OK",
    });

    await handleTestProvider({ body: { customModelConfig: { provider: "codex-cli" } } }, res);
    expect(res.status).toHaveBeenCalledWith(200);

    testProviderConnection.mockRejectedValue(
      Object.assign(new Error("codex is not signed in"), { status: 401, code: "CLI_AUTH_REQUIRED" })
    );
    await handleTestProvider({ body: { customModelConfig: { provider: "codex-cli" } } }, res);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ success: false, code: "CLI_AUTH_REQUIRED" })
    );
  });
});
