import express from 'express';
import {
  generatePresentation,
  resolvePresentationImages,
} from "../controllers/generate.controller.js";
import { optionalAuth } from "../middleware/middleware.js";

const router = express.Router();

// Public / optional auth: Anyone can generate presentations
router.post("/", optionalAuth, generatePresentation);
router.post("/images", optionalAuth, resolvePresentationImages);

export default router;
