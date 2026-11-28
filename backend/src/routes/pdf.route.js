import express from "express";
import { analyzePdf } from "../controllers/pdf.controller.js";
import { optionalAuth } from "../middleware/middleware.js";

const router = express.Router();

router.post("/analyze", optionalAuth, analyzePdf);

export default router;
