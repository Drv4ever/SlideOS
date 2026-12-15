import { z } from "zod";

/**
 * Wire protocol constants and Zod contracts for the Underleaf-parity local-agent
 * runtime (`claude`, `codex`, `antigravity`, `opencode`).
 */

export const LOCAL_AGENT_IDS = ["claude", "codex", "antigravity", "opencode"];

export const LOCAL_AGENT_NAMES = Object.freeze({
  claude: "Claude",
  codex: "Codex",
  antigravity: "Antigravity",
  opencode: "OpenCode",
});

export const LOCAL_AGENT_COMMANDS = Object.freeze({
  claude: "claude",
  codex: "codex",
  antigravity: "agy",
  opencode: "opencode",
});

export const LOCAL_AGENT_DEFAULT_MODEL = "default";

export const LOCAL_AGENT_MODEL_ID = /^[A-Za-z0-9._:/#@+[\]-]{1,128}$/;
export const LOCAL_AGENT_EFFORT_ID = /^[A-Za-z0-9._-]{1,32}$/;
export const LOCAL_AGENT_RESUME_ID = /^[A-Za-z0-9._:-]{1,160}$/;

export const LOCAL_AGENT_PROMPT_MAX = 20_000;
export const LOCAL_AGENT_SELECTION_MAX = 8_000;
export const LOCAL_AGENT_ATTACHMENTS_MAX = 10;

export const LOCAL_AGENT_RUN_REQUEST_SCHEMA = z
  .object({
    agent: z.enum(LOCAL_AGENT_IDS),
    sessionId: z.string().min(1).max(128),
    prompt: z.string().trim().min(1).max(LOCAL_AGENT_PROMPT_MAX),
    model: z.string().regex(LOCAL_AGENT_MODEL_ID).optional(),
    effort: z.string().regex(LOCAL_AGENT_EFFORT_ID).optional(),
    resume: z.string().regex(LOCAL_AGENT_RESUME_ID).optional(),
    deck: z
      .object({
        title: z.string().max(500).optional(),
        theme: z.record(z.string(), z.unknown()).optional(),
        slides: z.array(z.record(z.string(), z.unknown())).max(200),
        slideNotes: z.array(z.string()).max(200).optional(),
        activeIndex: z.number().int().min(0).max(500).optional(),
      })
      .passthrough()
      .optional(),
    selection: z
      .object({
        slideIndex: z.number().int().min(0).max(500).optional(),
        text: z.string().max(LOCAL_AGENT_SELECTION_MAX),
        blockRole: z.string().max(64).optional(),
        blockIndex: z.number().int().min(0).max(200).optional(),
      })
      .strict()
      .optional(),
    attachments: z
      .array(
        z
          .object({
            id: z.string().min(1).max(128),
            name: z.string().min(1).max(512),
            mimeType: z.string().max(128).optional(),
            dataUrl: z.string().max(10_000_000).optional(),
            thumbDataUrl: z.string().max(500_000).optional(),
          })
          .strict()
      )
      .max(LOCAL_AGENT_ATTACHMENTS_MAX)
      .optional(),
    chatOptions: z
      .object({
        scope: z.enum(["active", "all", "range"]).optional(),
        scopeRange: z.string().max(64).optional(),
        customInstructions: z.string().max(4000).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const LOCAL_AGENT_SETUP_ACTIONS = ["install", "login"];

export const LOCAL_AGENT_SETUP_REQUEST_SCHEMA = z
  .object({
    agent: z.enum(LOCAL_AGENT_IDS),
    action: z.enum(LOCAL_AGENT_SETUP_ACTIONS),
  })
  .strict();

/**
 * Whether an agent communicates over the Agent Client Protocol (`<cmd> acp`)
 * rather than a one-shot/stream-json CLI runner.
 */
export function usesAcpProtocol(agentId) {
  return agentId === "antigravity" || agentId === "opencode";
}

/**
 * Clip long strings cleanly for status/action labels and error reporting.
 */
export function clipText(text, max = 120) {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!clean || clean.length <= max) return clean;
  return `${clean.slice(0, Math.max(1, max - 1))}…`;
}
