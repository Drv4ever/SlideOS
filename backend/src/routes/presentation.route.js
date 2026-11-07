import express from "express";
import { optionalAuth } from "../middleware/middleware.js";
import {
  createPresentation,
  deletePresentation,
  getMyPresentations,
  getMyPresentationById,
  getPublicPresentationById,
  updatePresentation,
  claimGuestPresentations,
} from "../controllers/presentation.controller.js";

const router = express.Router();

router.post("/", optionalAuth, createPresentation);
router.get("/", optionalAuth, getMyPresentations);
router.post("/claim", optionalAuth, claimGuestPresentations);
// Public share route: intentionally NOT behind auth so anyone with the link
// can view the deck (only if the owner enabled isPublic). Kept before /:id so
// the "share" segment is never captured as an id.
router.get("/share/:id", getPublicPresentationById);
router.get("/:id", optionalAuth, getMyPresentationById);
router.put("/:id", optionalAuth, updatePresentation);
router.delete("/:id", optionalAuth, deletePresentation);

export default router;
