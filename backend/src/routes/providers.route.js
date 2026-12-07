import express from "express";
import {
  getDiscoveredProviders,
  handleTestProvider,
} from "../controllers/providers.controller.js";
import { optionalAuth } from "../middleware/middleware.js";

const router = express.Router();

router.get("/discover", optionalAuth, getDiscoveredProviders);
router.post("/test", optionalAuth, handleTestProvider);

export default router;
