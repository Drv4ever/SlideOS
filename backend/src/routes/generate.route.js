import express from 'express';
import { generatePresentation } from "../controllers/generate.controller.js";
import { optionalAuth } from "../middleware/middleware.js";

const router = express.Router();

// Public / optional auth: Anyone can generate presentations
router.post("/", optionalAuth, generatePresentation);

export default router;
