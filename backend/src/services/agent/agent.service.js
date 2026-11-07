import { AGENT_SYSTEM_PROMPT, SLIDEOS_LAYOUTS } from "./agentTools.js";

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
      thought: "No output received",
      reply: "I couldn't process that request. Please try again.",
      actions: [],
    };
  }

  // Strip code fences if present
  let clean = rawText.replace(/```json/gi, "").replace(/```/g, "").trim();

  // Try parsing directly
  try {
    const parsed = JSON.parse(clean);
    return {
      thought: parsed.thought || "Processed request",
      reply: parsed.reply || "Done!",
      actions: Array.isArray(parsed.actions) ? parsed.actions : [],
    };
  } catch (err) {
    // Attempt to locate first { and last }
    const firstBrace = clean.indexOf("{");
    const lastBrace = clean.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        const substr = clean.slice(firstBrace, lastBrace + 1);
        const parsed = JSON.parse(substr);
        return {
          thought: parsed.thought || "Processed request",
          reply: parsed.reply || clean.slice(0, 100),
          actions: Array.isArray(parsed.actions) ? parsed.actions : [],
        };
      } catch (innerErr) {
        // Fall back to plain text reply with no actions
      }
    }

    return {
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
 * Execute Agent Chat Turn
 */
export async function runAgentChat({
  messages = [],
  deck = {},
  activeIndex = 0,
  customModelConfig = null,
}) {
  const apiKey = customModelConfig?.apiKey || process.env.GROQ_API_KEY;
  const baseUrl = customModelConfig?.baseUrl || "https://api.groq.com/openai/v1";
  const model = customModelConfig?.model || "openai/gpt-oss-120b";

  // Build deck context injection
  const deckContext = buildDeckContext({
    slides: deck.slides || [],
    activeIndex,
    theme: deck.theme,
    title: deck.title,
  });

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

  const systemMessage = {
    role: "system",
    content: `${AGENT_SYSTEM_PROMPT}\n\n${deckContext}`,
  };

  const payloadMessages = [
    systemMessage,
    ...messages.slice(-8), // Keep recent conversation context bounded
  ];

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({
        model,
        temperature: 0.3, // Low temperature for deterministic layout/tool assignment
        response_format: { type: "json_object" },
        messages: payloadMessages,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.warn(`Agent API error (${res.status}): ${errText}. Falling back.`);
      return fallbackAgentHandler({
        prompt: lastUserMsg,
        activeIndex,
        slides: deck.slides || [],
      });
    }

    const data = await res.json();
    const rawContent = data?.choices?.[0]?.message?.content;
    return parseAgentResponse(rawContent);
  } catch (err) {
    console.warn("Agent execution failed:", err.message);
    return fallbackAgentHandler({
      prompt: lastUserMsg,
      activeIndex,
      slides: deck.slides || [],
    });
  }
}
