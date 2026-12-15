import http from "http";
import crypto from "crypto";
import {
  clearDiscoveryCache,
  discoverProviders,
} from "../backend/src/services/llm/providerDiscovery.service.js";
import { testProviderConnection } from "../backend/src/services/llm/llmRouter.service.js";
import { generateWithGroq } from "../backend/src/services/groq.service.js";
import { validateGenerateInput } from "../backend/src/validaters/generate.validator.js";
import { runAgentChat } from "../backend/src/services/agent/agent.service.js";
import { auditDeckWithAI } from "../backend/src/services/agent/audit.service.js";
import { streamAgentChatResponse } from "../backend/src/controllers/agent.controller.js";
import {
  handleCancelLocalAgentRun,
  handleCancelLocalAgentSetup,
  handleListLocalAgents,
  handleRunLocalAgent,
  handleSetupLocalAgent,
} from "../backend/src/controllers/localAgent.controller.js";

const DEFAULT_PORT = Number(process.env.SLIDEOS_BRIDGE_PORT || 11435);
const HOST = "127.0.0.1";
const MAX_BODY_BYTES = 10 * 1024 * 1024;

function getBridgeToken() {
  return (
    process.env.SLIDEOS_BRIDGE_TOKEN ||
    globalThis.__SLIDEOS_BRIDGE_TOKEN__ ||
    (globalThis.__SLIDEOS_BRIDGE_TOKEN__ = `slideos_${crypto.randomBytes(12).toString("hex")}`)
  );
}

function parseOriginHost(origin) {
  try {
    return new URL(origin);
  } catch {
    return null;
  }
}

function isLocalhostOrigin(origin) {
  const parsed = parseOriginHost(origin);
  if (!parsed) return false;
  return parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
}

function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (isLocalhostOrigin(origin)) return true;

  const parsed = parseOriginHost(origin);
  if (!parsed) return false;

  if (parsed.origin === "https://slide-os.vercel.app" || parsed.hostname.endsWith(".vercel.app")) {
    return true;
  }

  const extra = String(process.env.SLIDEOS_ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return extra.includes(parsed.origin);
}

function applyCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-SlideOS-Bridge-Token, Accept"
  );
  res.setHeader("Access-Control-Allow-Private-Network", "true");
}

function enhanceResponse(res) {
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (payload) => {
    if (!res.headersSent) {
      res.setHeader("Content-Type", "application/json");
    }
    res.end(JSON.stringify(payload));
    return res;
  };
  return res;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Request body too large."), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error("Invalid JSON request body."), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

export function createBridgeServer() {
  const bridgeToken = getBridgeToken();

  return http.createServer(async (req, res) => {
    enhanceResponse(res);
    applyCorsHeaders(req, res);

    const origin = req.headers.origin;
    if (origin && !isAllowedOrigin(origin)) {
      return res.status(403).json({ success: false, error: "Origin not permitted by slideos-bridge." });
    }

    if (req.method === "OPTIONS") {
      res.statusCode = 204;
      return res.end();
    }

    const reqUrl = new URL(req.url || "/", `http://${HOST}:${DEFAULT_PORT}`);
    const pathname = reqUrl.pathname;

    if (req.method === "GET" && pathname === "/health") {
      return res.status(200).json({
        ok: true,
        service: "slideos-bridge",
        version: "1.0.0",
        requiresToken: Boolean(origin && !isLocalhostOrigin(origin)),
      });
    }

    if (origin && !isLocalhostOrigin(origin)) {
      const supplied = req.headers["x-slideos-bridge-token"];
      if (!supplied || supplied !== bridgeToken) {
        return res.status(401).json({
          success: false,
          code: "BRIDGE_TOKEN_REQUIRED",
          error: "Missing or invalid X-SlideOS-Bridge-Token. Copy the token from the slideos-bridge terminal.",
        });
      }
    }

    try {
      if (req.method === "GET" && pathname === "/v1/providers") {
        const force = reqUrl.searchParams.get("refresh") === "1" || reqUrl.searchParams.get("refresh") === "true";
        if (force) clearDiscoveryCache();
        const discovery = await discoverProviders({ force, allowLocalCli: true });
        return res.status(200).json({ success: true, data: discovery });
      }

      if (req.method === "GET" && pathname === "/v1/local-agent") {
        return await handleListLocalAgents(
          { query: { refresh: reqUrl.searchParams.get("refresh") || "" } },
          res,
          { allowLocalCli: true }
        );
      }

      if (req.method !== "POST") {
        return res.status(404).json({ success: false, error: "Not found" });
      }

      const body = await readJsonBody(req);

      if (pathname === "/v1/local-agent/runs") {
        return await handleRunLocalAgent(req, res, { body, allowLocalCli: true });
      }

      const cancelRunMatch = pathname.match(/^\/v1\/local-agent\/runs\/([^/]+)\/cancel$/);
      if (cancelRunMatch) {
        return await handleCancelLocalAgentRun(req, res, {
          sessionId: decodeURIComponent(cancelRunMatch[1]),
        });
      }

      if (pathname === "/v1/local-agent/setup") {
        return await handleSetupLocalAgent(req, res, { body, allowLocalCli: true });
      }

      const cancelSetupMatch = pathname.match(/^\/v1\/local-agent\/setup\/([^/]+)\/cancel$/);
      if (cancelSetupMatch) {
        return await handleCancelLocalAgentSetup(req, res, {
          agent: decodeURIComponent(cancelSetupMatch[1]),
        });
      }

      if (pathname === "/v1/providers/test") {
        const result = await testProviderConnection({
          providerConfig: body.customModelConfig || null,
          allowLocalCli: true,
        });
        return res.status(200).json({ success: true, data: result });
      }

      if (pathname === "/v1/generate") {
        const validationError = validateGenerateInput(body);
        if (validationError) {
          return res.status(400).json({ success: false, error: validationError });
        }
        const deck = await generateWithGroq({
          ...body,
          mode: body.mode || "generate",
          customModelConfig: body.customModelConfig || null,
          allowLocalCli: true,
        });
        return res.status(200).json({ success: true, data: deck });
      }

      if (pathname === "/v1/agent/chat") {
        if (!Array.isArray(body.messages) || body.messages.length === 0) {
          return res.status(400).json({ success: false, error: "Missing required 'messages' array." });
        }
        const result = await runAgentChat({
          messages: body.messages,
          deck: body.deck || {},
          activeIndex: Number(body.activeIndex) || 0,
          customModelConfig: body.customModelConfig || null,
          chatOptions: body.chatOptions || {},
          allowLocalCli: true,
        });
        return res.status(200).json({ success: true, data: result });
      }

      if (pathname === "/v1/agent/chat/stream") {
        return await streamAgentChatResponse({
          req,
          res,
          body,
          allowLocalCli: true,
        });
      }

      if (pathname === "/v1/agent/audit") {
        const result = await auditDeckWithAI({
          deck: body.deck || {},
          customModelConfig: body.customModelConfig || null,
          includeAiFixes: Boolean(body.includeAiFixes),
          allowLocalCli: true,
        });
        return res.status(200).json({ success: true, data: result });
      }

      return res.status(404).json({ success: false, error: "Not found" });
    } catch (error) {
      const status = error.status && error.status >= 400 && error.status < 600 ? error.status : 500;
      return res.status(status).json({
        success: false,
        error: error.message || "Bridge request failed.",
        code: error.code,
      });
    }
  });
}

export { getBridgeToken };
