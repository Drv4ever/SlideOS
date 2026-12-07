import {
  clearDiscoveryCache,
  discoverProviders,
} from "../services/llm/providerDiscovery.service.js";
import { testProviderConnection } from "../services/llm/llmRouter.service.js";

export async function getDiscoveredProviders(req, res) {
  try {
    const force = req.query?.refresh === "1" || req.query?.refresh === "true";
    if (force) {
      clearDiscoveryCache();
    }
    const discovery = await discoverProviders({ force });
    return res.status(200).json({
      success: true,
      data: discovery,
    });
  } catch (error) {
    console.error("Provider discovery error:", error);
    return res.status(500).json({
      success: false,
      error: "Failed to discover AI providers.",
      details: error.message,
    });
  }
}

export async function handleTestProvider(req, res) {
  try {
    const { customModelConfig = null } = req.body || {};
    const result = await testProviderConnection({ providerConfig: customModelConfig });
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    const status = error.status && error.status >= 400 && error.status < 600 ? error.status : 502;
    return res.status(status).json({
      success: false,
      error: error.message || "Provider connection test failed.",
      code: error.code || "PROVIDER_TEST_FAILED",
    });
  }
}
