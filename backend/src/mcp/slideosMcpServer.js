#!/usr/bin/env node
import http from "http";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { SLIDEOS_LAYOUTS } from "../services/agent/agentTools.js";

const SESSION_URL = process.env.SLIDEOS_SESSION_URL || "";
const SESSION_TOKEN = process.env.SLIDEOS_SESSION_TOKEN || "";

/**
 * Post a tool invocation directly to the SlideOS session IPC endpoint over
 * loopback HTTP without consulting global fetch mocks or proxy env vars.
 */
export function callSessionIpc(tool, params = {}, { url = SESSION_URL, token = SESSION_TOKEN } = {}) {
  return new Promise((resolve, reject) => {
    if (!url || !token) {
      return resolve({ ok: false, error: "SlideOS session IPC environment is not configured." });
    }

    const parsed = new URL("/mcp/tool", url);
    const body = JSON.stringify({ tool, params });

    const req = http.request(
      {
        hostname: parsed.hostname,
        port: parsed.port,
        path: parsed.pathname,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
          Authorization: `Bearer ${token}`,
        },
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          try {
            const raw = Buffer.concat(chunks).toString("utf8");
            resolve(JSON.parse(raw || "{}"));
          } catch (err) {
            reject(err);
          }
        });
      }
    );

    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

function toMcpResult(data) {
  const isError = data?.ok === false;
  return {
    content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
    ...(isError ? { isError: true } : {}),
  };
}

const SLIDEOS_GUIDE_TEXT = `SlideOS Presentation Editing Guide
==================================
12 Layout Archetypes:
- title-slide: Hero opening slide (heading + subtitle bullet)
- bullets-image: 2-4 structured cards ("Title\\nDetail" format) + right visual
- two-column: Side-by-side themes (supports leftTitle / rightTitle)
- big-stat: Single KPI headline + context
- section-divider: Chapter transition
- content-only: Clean heading + focused bullets
- timeline: Chronological milestones ("Phase\\nDetail" format)
- stat-grid: 2x2 metric grid ("Metric\\nContext" format)
- comparison: Option A vs Option B (supports leftTitle / rightTitle)
- agenda: Deck roadmap ("Section\\nSummary" format)
- quote: Key testimonial / quote with attribution
- closing: Wrap-up / CTA slide

Built-in Theme IDs:
cornflower, cosmos, fluent, dalibio, noir, terra, indigo, orbit, midnight, cursive, brush, handwritten

Editing Workflow:
1. Call slideos_read_deck first to see slide indices, layouts, current revision, and any attached image IDs.
2. Optionally call slideos_audit_deck or slideos_inspect_slide for deep review.
3. Apply changes with slideos_apply_edits, slideos_set_speaker_notes, slideos_update_theme, slideos_refresh_image, or slideos_attach_image.
4. Keep slide copy punchy, scannable, and outcome-driven.`;

/**
 * Create the SlideOS MCP Server wired to either a custom tool caller (tests)
 * or the active loopback SessionHub IPC endpoint.
 */
export function createSlideosMcpServer(invokeTool = (tool, params) => callSessionIpc(tool, params)) {
  const server = new McpServer(
    { name: "slideos", version: "1.0.0" },
    {
      instructions:
        "Use slideos_* tools to read, inspect, audit, and edit the open SlideOS presentation. Always use 0-based slideIndex values.",
    }
  );

  server.registerResource(
    "slideos-guide",
    "slideos://guide",
    {
      title: "SlideOS Deck & Layout Guide",
      description: "Supported SlideOS layout archetypes, theme IDs, and editing workflow",
      mimeType: "text/plain",
    },
    async () => ({
      contents: [{ uri: "slideos://guide", mimeType: "text/plain", text: SLIDEOS_GUIDE_TEXT }],
    })
  );

  server.registerTool(
    "slideos_read_deck",
    {
      title: "Read Presentation Deck",
      description:
        "Read the full presentation outline, active slide index, theme, revision, and attached image IDs.",
      inputSchema: {
        includeBullets: z.boolean().optional().describe("Include slide bullets (default true)"),
        includeNotes: z.boolean().optional().describe("Include speaker notes (default true)"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    async (args) => toMcpResult(await invokeTool("slideos_read_deck", args))
  );

  server.registerTool(
    "slideos_inspect_slide",
    {
      title: "Inspect Single Slide",
      description: "Inspect all details of a single slide by 0-based slideIndex.",
      inputSchema: {
        slideIndex: z.number().int().min(0).describe("0-based slide index"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    async (args) => toMcpResult(await invokeTool("slideos_inspect_slide", args))
  );

  server.registerTool(
    "slideos_audit_deck",
    {
      title: "Audit Deck Structure",
      description:
        "Score visual layout diversity, text density, and narrative pacing (0-100) with diagnostic findings.",
      inputSchema: {},
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    async () => toMcpResult(await invokeTool("slideos_audit_deck", {}))
  );

  const layoutEnum = z.enum(SLIDEOS_LAYOUTS);

  const editOperationSchema = z.discriminatedUnion("type", [
    z.object({
      type: z.literal("change_layout"),
      params: z.object({ slideIndex: z.number().int().min(0), layout: layoutEnum }),
    }),
    z.object({
      type: z.literal("update_slide"),
      params: z.object({
        slideIndex: z.number().int().min(0),
        heading: z.string().optional(),
        content: z.array(z.string()).optional(),
        imageKeyword: z.string().optional(),
        leftTitle: z.string().optional(),
        rightTitle: z.string().optional(),
      }),
    }),
    z.object({
      type: z.literal("insert_slide"),
      params: z.object({
        index: z.number().int().min(0),
        heading: z.string(),
        content: z.array(z.string()).optional(),
        layout: layoutEnum.optional(),
        imageKeyword: z.string().optional(),
        leftTitle: z.string().optional(),
        rightTitle: z.string().optional(),
      }),
    }),
    z.object({
      type: z.literal("delete_slide"),
      params: z.object({ slideIndex: z.number().int().min(0) }),
    }),
    z.object({
      type: z.literal("reorder_slide"),
      params: z.object({ fromIndex: z.number().int().min(0), toIndex: z.number().int().min(0) }),
    }),
    z.object({
      type: z.literal("set_column_titles"),
      params: z.object({
        slideIndex: z.number().int().min(0),
        leftTitle: z.string(),
        rightTitle: z.string(),
      }),
    }),
    z.object({
      type: z.literal("batch_update_slides"),
      params: z.object({
        updates: z.array(
          z.object({
            slideIndex: z.number().int().min(0),
            heading: z.string().optional(),
            content: z.array(z.string()).optional(),
            layout: layoutEnum.optional(),
            imageKeyword: z.string().optional(),
            leftTitle: z.string().optional(),
            rightTitle: z.string().optional(),
            speakerNotes: z.string().optional(),
          })
        ),
      }),
    }),
  ]);

  server.registerTool(
    "slideos_apply_edits",
    {
      title: "Apply Slide Edits",
      description:
        "Apply one or more structural or content edits to the open deck (change_layout, update_slide, insert_slide, delete_slide, reorder_slide, set_column_titles, batch_update_slides). Changes appear live on the user's canvas.",
      inputSchema: {
        expectedRevision: z.number().int().positive().optional().describe("Latest revision from slideos_read_deck"),
        reason: z.string().max(200).optional().describe("Brief summary of why these edits are made"),
        operations: z.array(editOperationSchema).min(1).max(30),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    async (args) => toMcpResult(await invokeTool("slideos_apply_edits", args))
  );

  server.registerTool(
    "slideos_set_speaker_notes",
    {
      title: "Set Presenter Speaker Notes",
      description: "Write or update presenter speaker notes for one or more slides.",
      inputSchema: {
        expectedRevision: z.number().int().positive().optional(),
        notesByIndex: z
          .array(
            z.object({
              slideIndex: z.number().int().min(0),
              notes: z.string(),
            })
          )
          .min(1),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    async (args) => toMcpResult(await invokeTool("slideos_set_speaker_notes", args))
  );

  server.registerTool(
    "slideos_update_theme",
    {
      title: "Update Presentation Theme",
      description:
        "Apply a built-in SlideOS theme (cornflower, cosmos, fluent, dalibio, noir, terra, indigo, orbit, midnight, cursive, brush, handwritten) or custom hex colors and fonts.",
      inputSchema: {
        expectedRevision: z.number().int().positive().optional(),
        themeId: z.string().optional(),
        primary: z.string().optional(),
        accent: z.string().optional(),
        background: z.string().optional(),
        text: z.string().optional(),
        headingFont: z.string().optional(),
        bodyFont: z.string().optional(),
        applyAll: z.boolean().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    async (args) => toMcpResult(await invokeTool("slideos_update_theme", args))
  );

  server.registerTool(
    "slideos_refresh_image",
    {
      title: "Refresh Slide Visual",
      description: "Queue a stock photo or AI-generated visual refresh for a slide.",
      inputSchema: {
        expectedRevision: z.number().int().positive().optional(),
        slideIndex: z.number().int().min(0),
        imageKeyword: z.string().min(1),
        mode: z.enum(["stock", "ai"]).optional(),
        prompt: z.string().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    async (args) => toMcpResult(await invokeTool("slideos_refresh_image", args))
  );

  server.registerTool(
    "slideos_attach_image",
    {
      title: "Place Attached Image on Slide",
      description:
        "Place a user-attached image from the current chat onto a slide by its attachmentId (never pass raw base64).",
      inputSchema: {
        expectedRevision: z.number().int().positive().optional(),
        slideIndex: z.number().int().min(0),
        attachmentId: z.string().min(1),
        alt: z.string().optional(),
        layout: layoutEnum.optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    async (args) => toMcpResult(await invokeTool("slideos_attach_image", args))
  );

  return server;
}

const argv1 =
  typeof process !== "undefined" && Array.isArray(process.argv) ? process.argv[1] || "" : "";
const isEntrypoint = /(?:^|[\\/])slideosMcpServer\.js$/i.test(argv1);

if (isEntrypoint) {
  const server = createSlideosMcpServer();
  const transport = new StdioServerTransport();
  server.connect(transport).catch((err) => {
    console.error("slideos-mcp server fatal error:", err);
    process.exit(1);
  });
}
