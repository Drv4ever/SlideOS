import {
  AGENT_SYSTEM_PROMPT,
  AGENT_RESPONSE_SCHEMA,
  SLIDEOS_LAYOUTS,
  ALLOWED_ACTION_TYPES,
  ANALYSIS_TOOL_TYPES,
} from "./agentTools.js";
import { auditDeckStructure } from "./audit.service.js";
import { invokeLLM, isCliProvider, normalizeProviderConfig } from "../llm/llmRouter.service.js";

/**
 * Format the current presentation state into a compact context summary for the agent.
 */
export function buildDeckContext({
  slides = [],
  activeIndex = 0,
  theme = {},
  title = "",
  scope = "all",
  scopeRange = "",
  customInstructions = "",
}) {
  const slidesSummary = slides
    .map((s, i) => {
      const heading = s.heading || "Untitled";
      const layout = s.layout || s.layoutPattern || "content-only";
      const bullets = Array.isArray(s.content) ? s.content : [];
      const notes = s.speakerNotes || "";
      const colInfo =
        s.leftTitle || s.rightTitle
          ? `\nColumn Titles: left="${s.leftTitle || ""}", right="${s.rightTitle || ""}"`
          : "";
      const imgInfo = s.imageKeyword ? `\nImage Keyword: "${s.imageKeyword}"` : "";
      return `[Slide ${i + 1}] (index: ${i}, layout: "${layout}")
Heading: "${heading}"
Bullets:
${bullets.length ? bullets.map((b) => `  - ${b}`).join("\n") : "  (none)"}${colInfo}${imgInfo}
${notes ? `Speaker Notes: "${notes}"` : ""}`;
    })
    .join("\n\n");

  const scopeNote =
    scope === "active"
      ? `\nTARGET SCOPE: Focus edits strictly on Slide ${activeIndex + 1} (index: ${activeIndex}) unless the user explicitly asks otherwise.`
      : scope === "range" && scopeRange
        ? `\nTARGET SCOPE: Focus edits on slide range "${scopeRange}" (1-based slide numbers).`
        : "\nTARGET SCOPE: Whole presentation.";

  const customNote = customInstructions?.trim()
    ? `\nUSER CUSTOM INSTRUCTIONS:\n${customInstructions.trim()}`
    : "";

  return `PRESENTATION CONTEXT:
Deck Title: "${title || "Untitled"}"
Total Slides: ${slides.length}
Currently Active Slide: Slide ${activeIndex + 1} (index: ${activeIndex})
Theme Palette: Primary=${theme?.primary || "default"}, Accent=${theme?.accent || "default"}, Fonts=${theme?.headingFont || "default"}/${theme?.bodyFont || "default"}${scopeNote}${customNote}

SLIDES GRAPH:
${slidesSummary || "(No slides yet)"}`;
}

/**
 * Clean and parse LLM JSON output defensibly
 */
export function parseAgentResponse(rawText) {
  if (!rawText || typeof rawText !== "string") {
    return {
      status: "done",
      thought: "No output received",
      reply: "I couldn't process that request. Please try again.",
      actions: [],
    };
  }

  const clean = rawText.replace(/```json/gi, "").replace(/```/g, "").trim();

  const normalizeParsed = (parsed) => {
    const actions = Array.isArray(parsed.actions) ? parsed.actions : [];
    const hasAnalysisTool = actions.some((a) => ANALYSIS_TOOL_TYPES.has(a?.type));
    const status =
      parsed.status === "continue" || parsed.status === "done"
        ? parsed.status
        : hasAnalysisTool
          ? "continue"
          : "done";

    return {
      status,
      thought: parsed.thought || "Processed request",
      reply: parsed.reply || "Done!",
      actions,
    };
  };

  try {
    return normalizeParsed(JSON.parse(clean));
  } catch {
    const firstBrace = clean.indexOf("{");
    const lastBrace = clean.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        const substr = clean.slice(firstBrace, lastBrace + 1);
        const parsed = JSON.parse(substr);
        return {
          ...normalizeParsed(parsed),
          reply: parsed.reply || clean.slice(0, 100),
        };
      } catch {
        // Fall back to plain text reply with no actions
      }
    }

    return {
      status: "done",
      thought: "Emitted non-JSON text",
      reply: clean,
      actions: [],
    };
  }
}

/**
 * Deterministic fallback agent for zero-API key / offline development
 */
export function fallbackAgentHandler({ prompt, activeIndex = 0, slides = [] }) {
  const lower = (prompt || "").toLowerCase();
  const currentSlide = slides[activeIndex] || {};

  const matchedLayout = SLIDEOS_LAYOUTS.find((l) => lower.includes(l));
  if (matchedLayout) {
    return {
      thought: `Matched request to switch layout to "${matchedLayout}".`,
      reply: `I've switched Slide ${activeIndex + 1} to the "${matchedLayout}" layout.`,
      actions: [
        {
          type: "change_layout",
          params: { slideIndex: activeIndex, layout: matchedLayout },
        },
      ],
    };
  }

  if (lower.includes("punchy") || lower.includes("concise") || lower.includes("short")) {
    const bullets = Array.isArray(currentSlide.content) ? currentSlide.content : [];
    const shortened = bullets.map((b) => b.split(".")[0].trim().slice(0, 60));
    return {
      thought: "Trimmed slide text to increase punchiness and scannability.",
      reply: `I've condensed the text on Slide ${activeIndex + 1} to make it more impactful and direct.`,
      actions: [
        {
          type: "update_slide",
          params: {
            slideIndex: activeIndex,
            heading: currentSlide.heading ? `Key Takeaway: ${currentSlide.heading}` : "Key Insight",
            content: shortened.length ? shortened : ["Immediate value delivery", "Accelerated execution"],
          },
        },
      ],
    };
  }

  if (lower.includes("timeline") || lower.includes("roadmap") || lower.includes("steps")) {
    return {
      thought: "Transformed slide into an executive 3-step timeline.",
      reply: `I've converted Slide ${activeIndex + 1} into a structured 3-phase timeline layout.`,
      actions: [
        {
          type: "change_layout",
          params: { slideIndex: activeIndex, layout: "timeline" },
        },
        {
          type: "update_slide",
          params: {
            slideIndex: activeIndex,
            heading: "Strategic Execution Roadmap",
            content: [
              "Phase 1\nFoundation & Market Discovery",
              "Phase 2\nProduct Build & Core Integrations",
              "Phase 3\nScale & Community Adoption",
            ],
          },
        },
      ],
    };
  }

  if (lower.includes("stat") || lower.includes("metrics") || lower.includes("numbers")) {
    return {
      thought: "Formatted slide content into a 4-metric stat grid.",
      reply: `I've restructured Slide ${activeIndex + 1} into a high-impact 4-metric stat grid.`,
      actions: [
        {
          type: "change_layout",
          params: { slideIndex: activeIndex, layout: "stat-grid" },
        },
        {
          type: "update_slide",
          params: {
            slideIndex: activeIndex,
            heading: "Key Performance Indicators",
            content: [
              "10x\nFaster Generation Speed",
              "98%\nLayout Consistency Parity",
              "$0\nCloud Infrastructure Cost",
              "100%\nClient-Side PPTX Fidelity",
            ],
          },
        },
      ],
    };
  }

  if (lower.includes("notes") || lower.includes("speech") || lower.includes("speaker")) {
    const heading = currentSlide.heading || "this slide";
    return {
      thought: "Generated natural presenter speaking script.",
      reply: `I've generated concise speaker notes for Slide ${activeIndex + 1}.`,
      actions: [
        {
          type: "generate_speaker_notes",
          params: {
            slideIndex: activeIndex,
            notes: `When presenting ${heading}, emphasize the practical business impact first. Walk through the core bullets sequentially, pausing after the primary takeaway to engage the audience.`,
          },
        },
      ],
    };
  }

  return {
    thought: "Standard conversational advisory response.",
    reply: `I'm analyzing your deck. You have ${slides.length} slides with Slide ${activeIndex + 1} active. You can ask me to change layouts (e.g., 'switch to timeline' or 'convert to stat-grid'), rewrite bullets for punchiness, or generate speaker notes!`,
    actions: [],
  };
}

/**
 * Execute a single tool or mutation against the in-memory workingDeck
 * and return an observation for the LLM's internal reasoning loop.
 */
export function executeAgentTool({ action, workingDeck, attachmentRegistry = null }) {
  if (!action || typeof action !== "object") {
    return { observation: "Invalid action object ignored.", mutation: null };
  }

  const { type, params = {} } = action;
  const slides = workingDeck.slides;

  // 1. Read-only Analysis Tools (never sent to frontend as canvas mutations)
  if (type === "audit_deck") {
    const audit = auditDeckStructure(workingDeck);
    return {
      observation: `Audit Result -> Score: ${audit.score}/100 (Visual: ${audit.visualScore}%, Density: ${audit.densityScore}%, Pacing: ${audit.pacingScore}%). Findings: ${audit.feedback.join(" | ")}. Recommended fixes: ${audit.recommendedFixes.map((f) => f.description).join(" | ") || "None"}`,
      mutation: null,
    };
  }

  if (type === "inspect_slide") {
    const idx = Number(params.slideIndex);
    const slide = slides[idx];
    if (!slide) {
      return {
        observation: `Slide index ${idx} does not exist (total slides: ${slides.length}).`,
        mutation: null,
      };
    }
    return {
      observation: `Slide ${idx + 1} (index ${idx}) -> Layout: "${slide.layout || slide.layoutPattern || "content-only"}", Heading: "${slide.heading || ""}", Bullets: ${JSON.stringify(slide.content || [])}, LeftTitle: "${slide.leftTitle || ""}", RightTitle: "${slide.rightTitle || ""}", ImageKeyword: "${slide.imageKeyword || ""}", SpeakerNotes: "${slide.speakerNotes || ""}"`,
      mutation: null,
    };
  }

  // 2. Whitelisted Canvas Mutation Tools
  if (!ALLOWED_ACTION_TYPES.has(type)) {
    return {
      observation: `Unsupported action "${type}" ignored. Only use the allowed tools.`,
      mutation: null,
    };
  }

  if (type === "change_layout" && typeof params.slideIndex === "number") {
    const slide = slides[params.slideIndex];
    if (!slide) {
      return { observation: `Slide index ${params.slideIndex} out of range.`, mutation: null };
    }
    if (!SLIDEOS_LAYOUTS.includes(params.layout)) {
      return { observation: `Invalid layout "${params.layout}".`, mutation: null };
    }
    slide.layout = params.layout;
    slide.layoutPattern = params.layout;
    return {
      observation: `Changed Slide ${params.slideIndex + 1} layout to "${params.layout}".`,
      mutation: { type, params },
    };
  }

  if (type === "update_slide" && typeof params.slideIndex === "number") {
    const slide = slides[params.slideIndex];
    if (!slide) {
      return { observation: `Slide index ${params.slideIndex} out of range.`, mutation: null };
    }
    if (params.heading !== undefined) slide.heading = params.heading;
    if (Array.isArray(params.content)) slide.content = params.content;
    if (params.imageKeyword) slide.imageKeyword = params.imageKeyword;
    if (params.leftTitle !== undefined) slide.leftTitle = params.leftTitle;
    if (params.rightTitle !== undefined) slide.rightTitle = params.rightTitle;
    return {
      observation: `Updated Slide ${params.slideIndex + 1} (heading: "${slide.heading}", bullets: ${Array.isArray(slide.content) ? slide.content.length : 0}).`,
      mutation: { type, params },
    };
  }

  if (type === "insert_slide" && typeof params.index === "number") {
    const insertIdx = Math.max(0, Math.min(slides.length, params.index));
    const newSlide = {
      heading: params.heading || "New Slide",
      content: Array.isArray(params.content) ? params.content : ["Key point"],
      layout: SLIDEOS_LAYOUTS.includes(params.layout) ? params.layout : "content-only",
      imageKeyword: params.imageKeyword || "",
      ...(params.leftTitle ? { leftTitle: params.leftTitle } : {}),
      ...(params.rightTitle ? { rightTitle: params.rightTitle } : {}),
    };
    slides.splice(insertIdx, 0, newSlide);
    return {
      observation: `Inserted "${newSlide.heading}" (${newSlide.layout}) at index ${insertIdx}. Total slides: ${slides.length}.`,
      mutation: { type, params: { ...params, index: insertIdx, layout: newSlide.layout } },
    };
  }

  if (type === "delete_slide" && typeof params.slideIndex === "number") {
    if (slides.length <= 1 || !slides[params.slideIndex]) {
      return { observation: `Cannot delete slide at index ${params.slideIndex}.`, mutation: null };
    }
    const [removed] = slides.splice(params.slideIndex, 1);
    return {
      observation: `Deleted Slide ${params.slideIndex + 1} ("${removed.heading || "Untitled"}"). Total slides: ${slides.length}.`,
      mutation: { type, params },
    };
  }

  if (type === "reorder_slide" && typeof params.fromIndex === "number" && typeof params.toIndex === "number") {
    const { fromIndex, toIndex } = params;
    if (!slides[fromIndex] || toIndex < 0 || toIndex >= slides.length) {
      return { observation: `Invalid reorder indices (${fromIndex} -> ${toIndex}).`, mutation: null };
    }
    const [moved] = slides.splice(fromIndex, 1);
    slides.splice(toIndex, 0, moved);
    return {
      observation: `Moved "${moved.heading || "Slide"}" from index ${fromIndex} to ${toIndex}.`,
      mutation: { type, params },
    };
  }

  if (type === "generate_speaker_notes" && typeof params.slideIndex === "number") {
    const slide = slides[params.slideIndex];
    if (!slide) {
      return { observation: `Slide index ${params.slideIndex} out of range.`, mutation: null };
    }
    slide.speakerNotes = params.notes || "";
    return {
      observation: `Added speaker notes to Slide ${params.slideIndex + 1}.`,
      mutation: { type, params },
    };
  }

  if (type === "set_column_titles" && typeof params.slideIndex === "number") {
    const slide = slides[params.slideIndex];
    if (!slide) {
      return { observation: `Slide index ${params.slideIndex} out of range.`, mutation: null };
    }
    slide.leftTitle = String(params.leftTitle || "Option A");
    slide.rightTitle = String(params.rightTitle || "Option B");
    return {
      observation: `Set column titles on Slide ${params.slideIndex + 1} to "${slide.leftTitle}" / "${slide.rightTitle}".`,
      mutation: {
        type,
        params: {
          slideIndex: params.slideIndex,
          leftTitle: slide.leftTitle,
          rightTitle: slide.rightTitle,
        },
      },
    };
  }

  if (type === "update_theme") {
    const nextTheme = { ...(workingDeck.theme || {}) };
    if (params.primary) nextTheme.primary = params.primary;
    if (params.accent) nextTheme.accent = params.accent;
    if (params.background) nextTheme.background = params.background;
    if (params.text) nextTheme.text = params.text;
    if (params.headingFont) nextTheme.headingFont = params.headingFont;
    if (params.bodyFont) nextTheme.bodyFont = params.bodyFont;
    workingDeck.theme = nextTheme;
    return {
      observation: `Updated presentation theme${params.themeId ? ` to "${params.themeId}"` : ""}.`,
      mutation: { type, params },
    };
  }

  if (type === "regenerate_image" && typeof params.slideIndex === "number") {
    const slide = slides[params.slideIndex];
    if (!slide) {
      return { observation: `Slide index ${params.slideIndex} out of range.`, mutation: null };
    }
    const mode = params.mode === "ai" ? "ai" : "stock";
    const imageKeyword = String(params.imageKeyword || slide.imageKeyword || slide.heading || "presentation").trim();
    slide.imageKeyword = imageKeyword;
    return {
      observation: `Queued ${mode} visual refresh for Slide ${params.slideIndex + 1} ("${imageKeyword}").`,
      mutation: {
        type,
        params: {
          slideIndex: params.slideIndex,
          imageKeyword,
          mode,
          prompt: params.prompt || "",
        },
      },
    };
  }

  if (type === "batch_update_slides" && Array.isArray(params.updates)) {
    const validUpdates = [];
    for (const u of params.updates) {
      if (!u || typeof u.slideIndex !== "number" || !slides[u.slideIndex]) continue;
      const slide = slides[u.slideIndex];
      const sanitized = { slideIndex: u.slideIndex };
      if (u.heading !== undefined) {
        slide.heading = u.heading;
        sanitized.heading = u.heading;
      }
      if (Array.isArray(u.content)) {
        slide.content = u.content;
        sanitized.content = u.content;
      }
      if (u.layout && SLIDEOS_LAYOUTS.includes(u.layout)) {
        slide.layout = u.layout;
        slide.layoutPattern = u.layout;
        sanitized.layout = u.layout;
      }
      if (u.imageKeyword) {
        slide.imageKeyword = u.imageKeyword;
        sanitized.imageKeyword = u.imageKeyword;
      }
      if (u.leftTitle !== undefined) {
        slide.leftTitle = u.leftTitle;
        sanitized.leftTitle = u.leftTitle;
      }
      if (u.rightTitle !== undefined) {
        slide.rightTitle = u.rightTitle;
        sanitized.rightTitle = u.rightTitle;
      }
      if (u.speakerNotes !== undefined) {
        slide.speakerNotes = u.speakerNotes;
        sanitized.speakerNotes = u.speakerNotes;
      }
      validUpdates.push(sanitized);
    }

    if (validUpdates.length === 0) {
      return { observation: "No valid slide updates found in batch_update_slides.", mutation: null };
    }
    return {
      observation: `Batch-updated ${validUpdates.length} slide(s).`,
      mutation: { type, params: { updates: validUpdates } },
    };
  }

  if (type === "generate_all_speaker_notes" && Array.isArray(params.notesByIndex)) {
    const validEntries = [];
    for (const entry of params.notesByIndex) {
      if (!entry || typeof entry.slideIndex !== "number" || !slides[entry.slideIndex]) continue;
      const notes = String(entry.notes || "");
      slides[entry.slideIndex].speakerNotes = notes;
      validEntries.push({ slideIndex: entry.slideIndex, notes });
    }
    if (validEntries.length === 0) {
      return { observation: "No valid speaker notes entries supplied.", mutation: null };
    }
    return {
      observation: `Generated speaker notes for ${validEntries.length} slide(s).`,
      mutation: { type, params: { notesByIndex: validEntries } },
    };
  }

  if (type === "attach_image_to_slide" && typeof params.slideIndex === "number") {
    const slide = slides[params.slideIndex];
    if (!slide) {
      return { observation: `Slide index ${params.slideIndex} out of range.`, mutation: null };
    }
    const attachmentId = String(params.attachmentId || "").trim();
    const matched = attachmentRegistry?.get(attachmentId);
    if (!matched) {
      return {
        observation: `Attachment "${attachmentId}" not found in this chat. Ask the user to attach or paste the image again if needed.`,
        mutation: null,
      };
    }
    const nextLayout =
      params.layout && SLIDEOS_LAYOUTS.includes(params.layout)
        ? params.layout
        : slide.layout === "content-only"
          ? "bullets-image"
          : slide.layout;

    if (nextLayout) {
      slide.layout = nextLayout;
      slide.layoutPattern = nextLayout;
    }
    slide.image = {
      url: matched.dataUrl,
      thumb: matched.thumbDataUrl || matched.dataUrl,
      alt: params.alt || matched.name || "Attached slide image",
    };

    return {
      observation: `Placed attached image "${matched.name}" onto Slide ${params.slideIndex + 1}${nextLayout ? ` (layout: ${nextLayout})` : ""}.`,
      mutation: {
        type,
        params: {
          slideIndex: params.slideIndex,
          attachmentId,
          alt: params.alt || matched.name || "Attached slide image",
          ...(nextLayout ? { layout: nextLayout } : {}),
        },
      },
    };
  }

  return { observation: `Invalid parameters for "${type}".`, mutation: null };
}

/**
 * Execute Agent Chat Turn with an internal multi-step ReAct loop.
 * Emits real-time lifecycle events via `onEvent` and supports AbortSignal cancellation.
 */
export async function runAgentChat({
  messages = [],
  deck = {},
  activeIndex = 0,
  customModelConfig = null,
  chatOptions = {},
  maxSteps = 5,
  signal = null,
  onEvent = null,
  allowLocalCli = null,
}) {
  const normalized = normalizeProviderConfig(customModelConfig);
  const lastUserMsg = messages[messages.length - 1]?.content || "";
  const isExplicitCustomProvider = Boolean(
    customModelConfig &&
      (isCliProvider(normalized.provider) ||
        normalized.provider !== "groq" ||
        customModelConfig.apiKey ||
        customModelConfig.baseUrl)
  );

  // If no API key configured and using default Groq, use deterministic smart fallback
  if (!isExplicitCustomProvider && !process.env.GROQ_API_KEY) {
    console.warn("No GROQ_API_KEY or custom model found, using smart fallback agent.");
    return fallbackAgentHandler({
      prompt: lastUserMsg,
      activeIndex,
      slides: deck.slides || [],
    });
  }

  const workingDeck = {
    title: deck.title || "",
    theme: deck.theme || {},
    slides: Array.isArray(deck.slides) ? JSON.parse(JSON.stringify(deck.slides)) : [],
  };

  const accumulatedActions = [];
  const trace = [];
  const attachmentRegistry = new Map();
  for (const m of messages) {
    if (!Array.isArray(m?.attachments)) continue;
    for (const att of m.attachments) {
      if (att?.id && typeof att.dataUrl === "string" && att.dataUrl.startsWith("data:image/")) {
        attachmentRegistry.set(att.id, att);
      }
    }
  }

  const historyLimit = Math.max(4, Math.min(20, Number(chatOptions.historyLimit) || 16));
  const conversationHistory = messages
    .slice(-historyLimit)
    .map((m) => {
      const validAttachments = Array.isArray(m?.attachments)
        ? m.attachments.filter((att) => att && typeof att.dataUrl === "string" && att.dataUrl.startsWith("data:image/"))
        : [];
      const baseText = String(m.content || (validAttachments.length ? "Please examine the attached image(s)." : ""));
      if (validAttachments.length === 0) {
        return { role: m.role, content: baseText };
      }
      const tags = validAttachments
        .map((att) => `[Attached Image attachmentId="${att.id}" name="${att.name || "image"}"]`)
        .join(" ");
      return {
        role: m.role,
        content: `${baseText}\n${tags}`.trim(),
        attachments: validAttachments,
      };
    });
  const temperature =
    typeof chatOptions.temperature === "number" ? chatOptions.temperature : 0.3;

  let lastThought = "Processed request.";
  let finalReply = "Done!";
  let activeProvider = normalized.provider;
  let activeModel = normalized.model;

  try {
    for (let step = 0; step < maxSteps; step++) {
      if (signal?.aborted) {
        const abortErr = new Error("Request aborted by user.");
        abortErr.name = "AbortError";
        throw abortErr;
      }

      onEvent?.({
        type: "status",
        state: "thinking",
        step: step + 1,
        maxSteps,
        provider: activeProvider,
        model: activeModel,
      });

      const deckContext = buildDeckContext({
        slides: workingDeck.slides,
        activeIndex: Math.min(activeIndex, Math.max(0, workingDeck.slides.length - 1)),
        theme: workingDeck.theme,
        title: workingDeck.title,
        scope: chatOptions.scope || "all",
        scopeRange: chatOptions.scopeRange || "",
        customInstructions: chatOptions.customInstructions || "",
      });

      const llmResult = await invokeLLM({
        providerConfig: customModelConfig,
        systemPrompt: `${AGENT_SYSTEM_PROMPT}\n\n${deckContext}`,
        messages: conversationHistory,
        jsonSchema: AGENT_RESPONSE_SCHEMA,
        jsonMode: true,
        temperature,
        stream: false,
        signal,
        allowLocalCli,
        onEvent: (ev) => {
          if (ev.type === "thinking" && ev.text) {
            onEvent?.({ type: "thought", step: step + 1, thought: ev.text });
          }
        },
      });

      activeProvider = llmResult.provider || activeProvider;
      activeModel = llmResult.model || activeModel;

      const parsed = parseAgentResponse(llmResult.content);
      lastThought = parsed.thought || lastThought;
      finalReply = parsed.reply || finalReply;

      if (parsed.thought) {
        onEvent?.({ type: "thought", step: step + 1, thought: parsed.thought });
      }

      const stepObservations = [];
      if (parsed.actions.length > 0) {
        onEvent?.({
          type: "status",
          state: "executing_tools",
          step: step + 1,
          maxSteps,
          provider: activeProvider,
          model: activeModel,
        });
      }

      for (const action of parsed.actions) {
        onEvent?.({
          type: "tool_start",
          step: step + 1,
          actionType: action?.type,
          params: action?.params || {},
        });

        const { observation, mutation } = executeAgentTool({
          action,
          workingDeck,
          attachmentRegistry,
        });
        stepObservations.push(observation);

        const traceItem = {
          step: step + 1,
          actionType: action?.type,
          observation,
          mutated: Boolean(mutation),
        };
        trace.push(traceItem);

        onEvent?.({
          type: "tool_result",
          ...traceItem,
        });

        if (mutation) {
          accumulatedActions.push(mutation);
        }
      }

      const isDone =
        parsed.status === "done" ||
        parsed.actions.length === 0 ||
        step === maxSteps - 1;

      if (isDone) {
        const resolvedReply =
          finalReply && finalReply !== "Done!"
            ? finalReply
            : accumulatedActions.length > 0
              ? `${lastThought ? `${lastThought}\n\n` : ""}Applied ${accumulatedActions.length} update(s): ${stepObservations.join(" ")}`
              : finalReply;
        return {
          thought: lastThought,
          reply: resolvedReply,
          actions: accumulatedActions,
          trace,
          provider: activeProvider,
          model: activeModel,
        };
      }

      conversationHistory.push(
        {
          role: "assistant",
          content: JSON.stringify({
            status: parsed.status,
            thought: parsed.thought,
            actions: parsed.actions,
          }),
        },
        {
          role: "user",
          content: `TOOL OBSERVATIONS (Internal Step ${step + 1}/${maxSteps}):\n${stepObservations.map((o) => `- ${o}`).join("\n")}\n\nAnalyze these results against the user's goal. Issue further tools with "status": "continue", or finish with "status": "done" and a polished final "reply".`,
        }
      );
    }

    return {
      thought: lastThought,
      reply: finalReply,
      actions: accumulatedActions,
      trace,
      provider: activeProvider,
      model: activeModel,
    };
  } catch (err) {
    if (err.name === "AbortError" || signal?.aborted) {
      throw err;
    }

    console.warn("Agent execution failed:", err.message);

    if (
      isExplicitCustomProvider &&
      ["CLI_NOT_INSTALLED", "CLI_AUTH_REQUIRED", "BRIDGE_REQUIRED"].includes(err.code)
    ) {
      throw err;
    }

    if (isExplicitCustomProvider && [401, 403, 404].includes(err.status)) {
      throw err;
    }

    if (accumulatedActions.length > 0) {
      return {
        thought: lastThought,
        reply: "I completed part of your request before encountering a connection issue.",
        actions: accumulatedActions,
        trace,
        provider: activeProvider,
        model: activeModel,
      };
    }

    return fallbackAgentHandler({
      prompt: lastUserMsg,
      activeIndex,
      slides: deck.slides || [],
    });
  }
}
