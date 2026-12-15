import express from "express";
import {
  handleCancelLocalAgentRun,
  handleCancelLocalAgentSetup,
  handleListLocalAgents,
  handleRunLocalAgent,
  handleSetupLocalAgent,
} from "../controllers/localAgent.controller.js";
import { optionalAuth } from "../middleware/middleware.js";

const router = express.Router();

router.get("/", optionalAuth, (req, res) => handleListLocalAgents(req, res));
router.post("/runs", optionalAuth, (req, res) => handleRunLocalAgent(req, res));
router.post("/runs/:sessionId/cancel", optionalAuth, (req, res) =>
  handleCancelLocalAgentRun(req, res)
);
router.post("/setup", optionalAuth, (req, res) => handleSetupLocalAgent(req, res));
router.post("/setup/:agent/cancel", optionalAuth, (req, res) =>
  handleCancelLocalAgentSetup(req, res)
);

export default router;
