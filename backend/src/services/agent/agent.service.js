import {
  AGENT_SYSTEM_PROMPT,
  SLIDEOS_LAYOUTS,
  ALLOWED_ACTION_TYPES,
  ANALYSIS_TOOL_TYPES,
} from "./agentTools.js";
import { auditDeckStructure } from "./audit.service.js";

/**
 * Format the current presentation state into a compact context summary for the agent.
 */
export function buildDeckContext({ slides = [], activeIndex = 0, theme = {}, title = "" }) {
  const slidesSummary = slides.map((s, i) => {
    const heading = s.heading || "Untitled";
    const layout = s.layout || s.layoutPattern || "content-only";
    const bullets = Array.isArray(s.content) ? s.content : [];
    const notes = s.speakerNotes || "";
    return `[Slide ${i + 1}] (index: ${i}, layout: "${layout}")
Heading: "${heading}"
Bullets:
${bullets.length ? bullets.map((b) => `  - ${b}`).join("\n") : "  (none)"}
${notes ? `Speaker Notes: "${notes}"` : ""}`;
  }).join("\n\n");

  return `PRESENTATION CONTEXT:
Deck Title: "${title || "Untitled"}"
Total Slides: ${slides.length}
Currently Active Slide: Slide ${activeIndex + 1} (index: ${activeIndex})
Theme Palette: Primary=${theme?.primary || "default"}, Accent=${theme?.accent || "default"}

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

  // Strip code fences if present
  let clean = rawText.replace(/```json/gi, "").replace(/```/g, "").trim();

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

  // Try parsing directly
  try {
    return normalizeParsed(JSON.parse(clean));
  } catch (err) {
    // Attempt to locate first { and last }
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
      } catch (innerErr) {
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

  // 1. Layout change request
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

  // 2. Make punchy / concise request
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

  // 3. Timeline request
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
              "Phase 1: Foundation & Market Discovery",
              "Phase 2: Product Build & Core Integrations",
              "Phase 3: Scale & Community Adoption",
            ],
          },
        },
      ],
    };
  }

  // 4. Stats request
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
              "10x Faster Generation Speed",
              "98% Layout Consistency Parity",
              "0$ Cloud Infrastructure Cost",
              "100% Client-Side PPTX Fidelity",
            ],
          },
        },
      ],
    };
  }

  // 5. Speaker notes request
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

  // 6. Generic answer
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
export function executeAgentTool({ action, workingDeck }) {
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
      observation: `Slide ${idx + 1} (index ${idx}) -> Layout: "${slide.layout || slide.layoutPattern || "content-only"}", Heading: "${slide.heading || ""}", Bullets: ${JSON.stringify(slide.content || [])}, SpeakerNotes: "${slide.speakerNotes || ""}"`,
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

  return { observation: `Invalid parameters for "${type}".`, mutation: null };
}

/**
 * Execute Agent Chat Turn with an internal multi-step ReAct loop.
 * The loop runs completely on the backend; only the final reply and
 * accumulated valid mutations are returned to the client.
 */
export async function runAgentChat({
  messages = [],
  deck = {},
  activeIndex = 0,
  customModelConfig = null,
  maxSteps = 5,
}) {
  const apiKey = customModelConfig?.apiKey || process.env.GROQ_API_KEY;
  const baseUrl = customModelConfig?.baseUrl || "https://api.groq.com/openai/v1";
  const model = customModelConfig?.model || "openai/gpt-oss-120b";

  const lastUserMsg = messages[messages.length - 1]?.content || "";

  // If no API key configured, use deterministic smart fallback
  if (!apiKey && !customModelConfig?.baseUrl?.includes("localhost")) {
    console.warn("No GROQ_API_KEY or custom model found, using smart fallback agent.");
    return fallbackAgentHandler({
      prompt: lastUserMsg,
      activeIndex,
      slides: deck.slides || [],
    });
  }

  // Deep-clone deck state so internal multi-step tool calls can mutate & re-analyze safely
  const workingDeck = {
    title: deck.title || "",
    theme: deck.theme || {},
    slides: Array.isArray(deck.slides) ? JSON.parse(JSON.stringify(deck.slides)) : [],
  };

  const accumulatedActions = [];
  const conversationHistory = messages.slice(-8);
  let lastThought = "Processed request.";
  let finalReply = "Done!";

  try {
    for (let step = 0; step < maxSteps; step++) {
      const deckContext = buildDeckContext({
        slides: workingDeck.slides,
        activeIndex: Math.min(activeIndex, Math.max(0, workingDeck.slides.length - 1)),
        theme: workingDeck.theme,
        title: workingDeck.title,
      });

      const systemMessage = {
        role: "system",
        content: `${AGENT_SYSTEM_PROMPT}\n\n${deckContext}`,
      };

      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify({
          model,
          temperature: 0.3,
          response_format: { type: "json_object" },
          messages: [systemMessage, ...conversationHistory],
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        console.warn(`Agent API error on step ${step + 1} (${res.status}): ${errText}.`);
        if (accumulatedActions.length > 0) {
          return {
            thought: lastThought,
            reply: "I applied the first set of updates before hitting an API limit. Review the canvas and let me know if you'd like to continue.",
            actions: accumulatedActions,
          };
        }
        return fallbackAgentHandler({
          prompt: lastUserMsg,
          activeIndex,
          slides: deck.slides || [],
        });
      }

      const data = await res.json();
      const rawContent = data?.choices?.[0]?.message?.content;
      const parsed = parseAgentResponse(rawContent);

      lastThought = parsed.thought || lastThought;
      finalReply = parsed.reply || finalReply;

      const stepObservations = [];
      for (const action of parsed.actions) {
        const { observation, mutation } = executeAgentTool({ action, workingDeck });
        stepObservations.push(observation);
        if (mutation) {
          accumulatedActions.push(mutation);
        }
      }

      const isDone =
        parsed.status === "done" ||
        parsed.actions.length === 0 ||
        step === maxSteps - 1;

      if (isDone) {
        return {
          thought: lastThought,
          reply: finalReply,
          actions: accumulatedActions,
        };
      }

      // Feed tool execution output back into the LLM for the next internal reasoning step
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
    };
  } catch (err) {
    console.warn("Agent execution failed:", err.message);
    if (accumulatedActions.length > 0) {
      return {
        thought: lastThought,
        reply: "I completed part of your request before encountering a connection issue.",
        actions: accumulatedActions,
      };
    }
    return fallbackAgentHandler({
      prompt: lastUserMsg,
      activeIndex,
      slides: deck.slides || [],
    });
  }
}
