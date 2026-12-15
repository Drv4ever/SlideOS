import http from "http";
import crypto from "crypto";
import { executeAgentTool } from "../agent/agent.service.js";
import { auditDeckStructure } from "../agent/audit.service.js";
import { SLIDEOS_LAYOUTS } from "../agent/agentTools.js";

/**
 * Extract canonical slide text/roles across both outline (`heading`, `content`)
 * and editor (`elements[]`) SlideOS schemas.
 */
export function extractSlideSummary(slide = {}, index = 0, slideNotes = []) {
  const elements = Array.isArray(slide.elements) ? slide.elements : [];
  const textEls = elements.filter(
    (e) => e && e.type === "text" && typeof e.content === "string" && e.content.trim()
  );
  const headingEl = elements.find((e) => e && e.type === "heading");
  const bulletEl = elements.find((e) => e && e.type === "bullet");
  const outlineBullets = Array.isArray(slide.content)
    ? slide.content.map((c) => String(c ?? "")).filter((c) => c.trim())
    : [];

  const heading =
    textEls.find((e) => e.bold)?.content ||
    textEls[0]?.content ||
    slide.heading ||
    headingEl?.content ||
    "Untitled";

  const restTexts = textEls
    .filter((t) => t.content !== heading)
    .map((t) => t.content.trim())
    .filter(Boolean);

  const bullets =
    restTexts.length > 0
      ? restTexts
      : outlineBullets.length > 0
        ? outlineBullets
        : Array.isArray(bulletEl?.items)
          ? bulletEl.items.map((x) => String(x ?? ""))
          : [];

  const fgImages = elements.filter((e) => e && e.type === "image" && e.zIndex !== 0);
  const hasImage = Boolean(slide.image?.url || slide.image?.thumb || fgImages.length > 0);
  const speakerNotes =
    typeof slide.speakerNotes === "string" && slide.speakerNotes
      ? slide.speakerNotes
      : String(slideNotes[index] || "");

  return {
    index,
    id: slide.id || `slide-${index}`,
    layout: slide.layout || slide.layoutPattern || "content-only",
    heading,
    bullets,
    leftTitle: slide.leftTitle || "",
    rightTitle: slide.rightTitle || "",
    imageKeyword: slide.imageKeyword || "",
    hasImage,
    speakerNotes,
  };
}

/**
 * Keep `elements[]` aligned with top-level `heading` / `content` mutations
 * when a slide already uses editor `elements`.
 */
function syncSlideElementsAfterMutation(slide, { heading, content } = {}) {
  if (!slide || !Array.isArray(slide.elements) || slide.elements.length === 0) return;

  const hasTextEls = slide.elements.some((e) => e && e.type === "text");
  if (!hasTextEls) {
    slide.elements = slide.elements.map((el) => {
      if (el?.type === "heading" && heading !== undefined) {
        return { ...el, content: heading };
      }
      if (el?.type === "bullet" && Array.isArray(content)) {
        return { ...el, items: content };
      }
      return el;
    });
    return;
  }

  if (heading !== undefined) {
    const headingIdx = slide.elements.findIndex((e) => e?.type === "text" && e.bold);
    const fallbackIdx = headingIdx >= 0 ? headingIdx : slide.elements.findIndex((e) => e?.type === "text");
    if (fallbackIdx >= 0) {
      slide.elements[fallbackIdx] = { ...slide.elements[fallbackIdx], content: heading };
    }
  }
}

function buildWorkingDeck(deck = {}, activeIndex = 0) {
  const rawSlides = Array.isArray(deck.slides) ? JSON.parse(JSON.stringify(deck.slides)) : [];
  const rawNotes = Array.isArray(deck.slideNotes) ? [...deck.slideNotes] : [];

  const slides = rawSlides.map((slide, i) => {
    const summary = extractSlideSummary(slide, i, rawNotes);
    return {
      ...slide,
      id: slide.id || `slide-${i}-${crypto.randomBytes(3).toString("hex")}`,
      layout: summary.layout,
      heading: summary.heading,
      content: summary.bullets,
      ...(summary.speakerNotes ? { speakerNotes: summary.speakerNotes } : {}),
    };
  });

  return {
    title: String(deck.title || "Untitled Presentation"),
    theme: deck.theme && typeof deck.theme === "object" ? JSON.parse(JSON.stringify(deck.theme)) : {},
    slides,
    slideNotes: slides.map((s, idx) => s.speakerNotes || rawNotes[idx] || ""),
    activeIndex: Math.max(0, Math.min(Number(activeIndex) || 0, Math.max(0, slides.length - 1))),
  };
}

function buildAttachmentRegistry(attachments = []) {
  const map = new Map();
  for (const att of attachments || []) {
    if (!att?.id) continue;
    const dataUrl = att.dataUrl || att.thumbDataUrl || "";
    if (!dataUrl) continue;
    map.set(att.id, {
      id: att.id,
      name: att.name || "image",
      mimeType: att.mimeType || "image/png",
      dataUrl,
      thumbDataUrl: att.thumbDataUrl || dataUrl,
    });
  }
  return map;
}

/**
 * Ephemeral in-memory deck & attachment session paired with a loopback-only
 * HTTP IPC endpoint so `slideos-mcp` tools mutate the active run live.
 */
export class LocalAgentSession {
  constructor({ id, token, deck, activeIndex = 0, attachments = [], chatOptions = {}, onSlideOps = null }) {
    this.id = id;
    this.token = token;
    this.workingDeck = buildWorkingDeck(deck, activeIndex);
    this.attachmentRegistry = buildAttachmentRegistry(attachments);
    this.chatOptions = chatOptions || {};
    this.onSlideOps = onSlideOps;
    this.revision = 1;
  }

  readDeck({ includeBullets = true, includeNotes = true } = {}) {
    const slides = this.workingDeck.slides.map((slide, idx) => {
      const info = extractSlideSummary(slide, idx, this.workingDeck.slideNotes);
      return {
        index: info.index,
        id: info.id,
        layout: info.layout,
        heading: info.heading,
        ...(includeBullets ? { bullets: info.bullets } : { bulletCount: info.bullets.length }),
        ...(info.leftTitle ? { leftTitle: info.leftTitle } : {}),
        ...(info.rightTitle ? { rightTitle: info.rightTitle } : {}),
        ...(info.imageKeyword ? { imageKeyword: info.imageKeyword } : {}),
        hasImage: info.hasImage,
        ...(includeNotes && info.speakerNotes ? { speakerNotes: info.speakerNotes } : {}),
      };
    });

    return {
      ok: true,
      revision: this.revision,
      title: this.workingDeck.title,
      totalSlides: slides.length,
      activeIndex: this.workingDeck.activeIndex,
      scope: this.chatOptions.scope || "all",
      ...(this.chatOptions.scopeRange ? { scopeRange: this.chatOptions.scopeRange } : {}),
      theme: {
        id: this.workingDeck.theme?.id || undefined,
        name: this.workingDeck.theme?.name || undefined,
        primary: this.workingDeck.theme?.primary || this.workingDeck.theme?.colors?.primary,
        accent: this.workingDeck.theme?.accent || this.workingDeck.theme?.colors?.accent,
        background: this.workingDeck.theme?.background || this.workingDeck.theme?.colors?.background,
        headingFont: this.workingDeck.theme?.headingFont || this.workingDeck.theme?.fontFamily?.heading,
        bodyFont: this.workingDeck.theme?.bodyFont || this.workingDeck.theme?.fontFamily?.body,
      },
      attachments: Array.from(this.attachmentRegistry.values()).map((a) => ({
        id: a.id,
        name: a.name,
        mimeType: a.mimeType,
      })),
      availableLayouts: SLIDEOS_LAYOUTS,
      slides,
    };
  }

  inspectSlide({ slideIndex }) {
    const idx = Number(slideIndex);
    const slide = this.workingDeck.slides[idx];
    if (!Number.isInteger(idx) || !slide) {
      return {
        ok: false,
        error: `Slide index ${slideIndex} does not exist (valid range: 0..${Math.max(0, this.workingDeck.slides.length - 1)}).`,
      };
    }

    const summary = extractSlideSummary(slide, idx, this.workingDeck.slideNotes);
    return {
      ok: true,
      revision: this.revision,
      slide: {
        ...summary,
        image: slide.image
          ? {
              alt: slide.image.alt || "",
              source: slide.image.source || "existing",
              hasUrl: Boolean(slide.image.url || slide.image.thumb),
            }
          : null,
      },
    };
  }

  auditDeck() {
    const report = auditDeckStructure(this.workingDeck);
    return {
      ok: true,
      revision: this.revision,
      ...report,
    };
  }

  applyActions({ expectedRevision, operations = [] } = {}) {
    if (
      expectedRevision !== undefined &&
      expectedRevision !== null &&
      Number(expectedRevision) !== this.revision
    ) {
      return {
        ok: false,
        code: "REVISION_MISMATCH",
        revision: this.revision,
        error: `Deck changed since revision ${expectedRevision} (current revision is ${this.revision}). Re-read with slideos_read_deck before editing.`,
      };
    }

    if (!Array.isArray(operations) || operations.length === 0) {
      return { ok: false, error: "Supply a non-empty 'operations' array." };
    }

    const observations = [];
    const mutations = [];

    for (const op of operations) {
      if (!op || typeof op !== "object") continue;
      const actionType = op.type;
      const params = { ...(op.params || {}) };

      if (actionType === "insert_slide" && !params.id) {
        params.id = `slide-${crypto.randomUUID().slice(0, 8)}`;
      }

      const { observation, mutation } = executeAgentTool({
        action: { type: actionType, params },
        workingDeck: this.workingDeck,
        attachmentRegistry: this.attachmentRegistry,
      });

      observations.push(observation);
      if (!mutation) continue;

      if (actionType === "insert_slide" && typeof mutation.params?.index === "number") {
        const inserted = this.workingDeck.slides[mutation.params.index];
        if (inserted) {
          inserted.id = params.id;
          mutation.params = { ...mutation.params, id: params.id };
        }
        this.workingDeck.slideNotes.splice(mutation.params.index, 0, "");
      } else if (actionType === "delete_slide" && typeof mutation.params?.slideIndex === "number") {
        this.workingDeck.slideNotes.splice(mutation.params.slideIndex, 1);
      } else if (actionType === "reorder_slide") {
        const { fromIndex, toIndex } = mutation.params;
        const [movedNote] = this.workingDeck.slideNotes.splice(fromIndex, 1);
        this.workingDeck.slideNotes.splice(toIndex, 0, movedNote || "");
      } else if (actionType === "update_slide") {
        syncSlideElementsAfterMutation(this.workingDeck.slides[mutation.params.slideIndex], mutation.params);
      } else if (actionType === "batch_update_slides" && Array.isArray(mutation.params?.updates)) {
        for (const u of mutation.params.updates) {
          syncSlideElementsAfterMutation(this.workingDeck.slides[u.slideIndex], u);
          if (u.speakerNotes !== undefined) {
            this.workingDeck.slideNotes[u.slideIndex] = u.speakerNotes;
          }
        }
      } else if (actionType === "generate_speaker_notes") {
        this.workingDeck.slideNotes[mutation.params.slideIndex] = mutation.params.notes || "";
      } else if (actionType === "generate_all_speaker_notes" && Array.isArray(mutation.params?.notesByIndex)) {
        for (const entry of mutation.params.notesByIndex) {
          this.workingDeck.slideNotes[entry.slideIndex] = entry.notes || "";
        }
      }

      mutations.push(mutation);
    }

    if (mutations.length > 0) {
      this.revision += 1;
      try {
        this.onSlideOps?.(mutations);
      } catch {
        // Ignore stream callback errors after client disconnect
      }
    }

    return {
      ok: mutations.length > 0,
      revision: this.revision,
      appliedCount: mutations.length,
      totalSlides: this.workingDeck.slides.length,
      observations,
    };
  }

  callTool(toolName, params = {}) {
    switch (toolName) {
      case "slideos_read_deck":
        return this.readDeck(params);
      case "slideos_inspect_slide":
        return this.inspectSlide(params);
      case "slideos_audit_deck":
        return this.auditDeck();
      case "slideos_apply_edits":
        return this.applyActions(params);
      case "slideos_set_speaker_notes":
        return this.applyActions({
          expectedRevision: params.expectedRevision,
          operations: [{ type: "generate_all_speaker_notes", params: { notesByIndex: params.notesByIndex || [] } }],
        });
      case "slideos_update_theme":
        return this.applyActions({
          expectedRevision: params.expectedRevision,
          operations: [{ type: "update_theme", params }],
        });
      case "slideos_refresh_image":
        return this.applyActions({
          expectedRevision: params.expectedRevision,
          operations: [{ type: "regenerate_image", params }],
        });
      case "slideos_attach_image":
        return this.applyActions({
          expectedRevision: params.expectedRevision,
          operations: [{ type: "attach_image_to_slide", params }],
        });
      default:
        return { ok: false, error: `Unknown tool: ${toolName}` };
    }
  }
}

/**
 * Manages active MCP IPC sessions over a single loopback HTTP server on 127.0.0.1.
 */
export class SessionHub {
  constructor() {
    this.sessions = new Map();
    this.tokens = new Map();
    this.server = null;
    this.port = null;
    this.starting = null;
  }

  async ensureStarted() {
    if (this.server && this.port) return this.port;
    if (this.starting) return this.starting;

    this.starting = new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => {
        this.handleHttpRequest(req, res);
      });
      server.on("error", (err) => {
        this.starting = null;
        reject(err);
      });
      server.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        this.server = server;
        this.port = typeof addr === "object" && addr ? addr.port : null;
        server.unref?.();
        this.starting = null;
        resolve(this.port);
      });
    });

    return this.starting;
  }

  handleHttpRequest(req, res) {
    res.setHeader("Content-Type", "application/json");
    if (req.method !== "POST" || req.url !== "/mcp/tool") {
      res.statusCode = 404;
      return res.end(JSON.stringify({ ok: false, error: "Not found" }));
    }

    const authHeader = String(req.headers.authorization || "");
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const sessionId = token ? this.tokens.get(token) : null;
    const session = sessionId ? this.sessions.get(sessionId) : null;
    if (!session) {
      res.statusCode = 401;
      return res.end(JSON.stringify({ ok: false, error: "Invalid or expired session token" }));
    }

    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      try {
        const payload = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
        const result = session.callTool(payload.tool, payload.params || {});
        res.statusCode = 200;
        res.end(JSON.stringify(result));
      } catch (err) {
        res.statusCode = 400;
        res.end(JSON.stringify({ ok: false, error: err.message || "Invalid tool payload" }));
      }
    });
  }

  async createSession({ deck, activeIndex, attachments, chatOptions, onSlideOps }) {
    const port = await this.ensureStarted();
    const id = crypto.randomUUID();
    const token = crypto.randomBytes(24).toString("hex");
    const session = new LocalAgentSession({
      id,
      token,
      deck,
      activeIndex,
      attachments,
      chatOptions,
      onSlideOps,
    });
    this.sessions.set(id, session);
    this.tokens.set(token, id);

    return {
      session,
      url: `http://127.0.0.1:${port}`,
      token,
      dispose: () => {
        this.sessions.delete(id);
        this.tokens.delete(token);
      },
    };
  }

  async close() {
    this.sessions.clear();
    this.tokens.clear();
    if (!this.server) return;
    const srv = this.server;
    this.server = null;
    this.port = null;
    await new Promise((resolve) => srv.close(() => resolve()));
  }
}

export const sharedSessionHub = new SessionHub();
