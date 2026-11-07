import express from "express";
import { handleAgentChat, handleDeckAudit } from "../controllers/agent.controller.js";
import { optionalAuth } from "../middleware/middleware.js";

const router = express.Router();

router.post("/chat", optionalAuth, handleAgentChat);
router.post("/audit", optionalAuth, handleDeckAudit);

export default router;
