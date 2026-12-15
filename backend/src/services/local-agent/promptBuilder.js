/**
 * Builds the prompt handed to local coding agents (`claude`, `codex`, `agy`, `opencode`)
 * paired with the `slideos` MCP server.
 */

const BASE_RULES = [
  "You are editing a SlideOS presentation through the `slideos` MCP tools.",
  "Always call `slideos_read_deck` when you need the latest slides, layouts, revision, or attached image IDs.",
  "Apply all presentation changes directly with `slideos_apply_edits`, `slideos_set_speaker_notes`, `slideos_update_theme`, `slideos_refresh_image`, or `slideos_attach_image` — do not output raw JSON action blocks in your final reply.",
  "Keep slide titles outcome-driven, bullets crisp and scannable, and prefer structured visual layouts (`stat-grid`, `timeline`, `comparison`, `bullets-image`, `big-stat`) over plain bullet walls when appropriate.",
  "Your final message goes directly to the user in clean Markdown. Never mention internal slide IDs, tool names, or JSON payloads unless explaining an error.",
];

/**
 * Format a compact turn prompt embedding active slide, target scope, selection,
 * and image attachments (using `attachmentId` so base64 never enters the prompt).
 */
export function buildLocalAgentPrompt({
  prompt,
  deck = {},
  activeIndex = 0,
  selection = null,
  attachments = [],
  chatOptions = {},
  resumed = false,
}) {
  const parts = [];
  const totalSlides = Array.isArray(deck?.slides) ? deck.slides.length : 0;
  const clampedActive = Math.max(0, Math.min(Number(activeIndex) || 0, Math.max(0, totalSlides - 1)));

  if (!resumed) {
    parts.push(BASE_RULES.join("\n"));
  }

  const scope = chatOptions?.scope || "all";
  const scopeDesc =
    scope === "active"
      ? `Target Scope: Focus edits strictly on active Slide ${clampedActive + 1} (0-based index ${clampedActive}) unless explicitly asked otherwise.`
      : scope === "range" && chatOptions?.scopeRange
        ? `Target Scope: Focus edits on slides ${chatOptions.scopeRange} (1-based slide numbers).`
        : "Target Scope: Whole presentation.";

  const contextLines = [
    `Deck: "${deck?.title || "Untitled Presentation"}" (${totalSlides} slide${totalSlides === 1 ? "" : "s"}, active slide: ${clampedActive + 1} / index ${clampedActive}).`,
    scopeDesc,
  ];
  if (chatOptions?.customInstructions?.trim()) {
    contextLines.push(`Custom Instructions: ${chatOptions.customInstructions.trim()}`);
  }
  parts.push(contextLines.join("\n"));

  if (selection?.text?.trim() || selection?.blockRole) {
    const slideNum = (typeof selection.slideIndex === "number" ? selection.slideIndex : clampedActive) + 1;
    const roleLabel = selection.blockRole ? `${selection.blockRole}` : "content";
    const quoted = selection.text?.trim()
      ? `\n${selection.text
          .trim()
          .split(/\r?\n/)
          .map((line) => `> ${line}`)
          .join("\n")}`
      : "";
    parts.push(
      `The user currently has selected (${roleLabel} on Slide ${slideNum}):${quoted}\nApply the request to this selection when appropriate.`
    );
  }

  if (Array.isArray(attachments) && attachments.length > 0) {
    const lines = attachments.map(
      (att) =>
        `- attachmentId="${att.id}" name="${att.name}"${att.filePath ? ` file="${att.filePath}"` : ""}`
    );
    parts.push(
      `Attached Images (inspect visually or place onto a slide with slideos_attach_image using its attachmentId):\n${lines.join("\n")}`
    );
  }

  parts.push(String(prompt || "").trim());
  return parts.join("\n\n");
}
