import { buildThemeBrief } from "../utils/themeBrief.js";
import { invokeLLM } from "./llm/llmRouter.service.js";

const FIELD_DEFINITIONS = `Field definitions:
- "heading": Slide title (concise, 3-8 words)
- "content": Array of strings following the text density rules and layout-specific formatting:
  - For "bullets-image": 2-4 items; format each as "<Short Card Title>\\n<1-sentence detail>" (newline between title and body) so each point renders as a crisp structured card.
  - For "stat-grid": 3-4 items; format EACH item strictly as "<Big Number/Metric>\\n<Short label & context>" (e.g. "98.4%\\nCustomer retention YoY").
  - For "timeline": 3-5 items; format EACH item strictly as "<Date/Phase>\\n<Milestone summary>" (e.g. "Q1 2026\\nLaunch public beta").
  - For "agenda": 3-5 items; format EACH item as "<Section Title>\\n<Brief 1-line description>".
  - For "content-only", "two-column", "comparison": concise, punchy points; start points with "**Lead-in:** explanation" when helpful so key takeaways stand out.
  - For "title-slide", "section-divider", "big-stat", "closing": 1 concise subtitle/context string.
  - For "quote": 1 attribution string (e.g. "Jane Doe, CTO at Acme").
- "leftTitle" / "rightTitle": Required ONLY when "layout" is "comparison" or "two-column". Short 2-4 word column headers (e.g. "Before Automation" / "After Automation"). Omit for other layouts.
- "imageKeyword": 2-4 word search query for a stock photo that visually enhances this slide. Extract the most visual/concrete concept from the slide content. Examples: "solar panels desert", "diverse team meeting", "city skyline night", "medical research lab", "abstract data visualization". DO NOT use generic words like "business", "technology", "concept". Be specific and concrete.
- "layout": One of these template types based on slide purpose:
  - "title-slide" → For the FIRST slide only. Large heading, subtitle, right visual panel.
  - "bullets-image" → For slides with 2-4 structured points + a strong visual. Heading top-left, cards on left, image on right.
  - "two-column" → For comparing two ideas or grouping 4-6 points. Two columns with "leftTitle"/"rightTitle" sub-headings.
  - "big-stat" → For a single key number/statistic or impactful claim. Large central number/text with supporting context.
  - "section-divider" → For major section transitions mid-deck. Minimal text over a full background image. Should NOT be used for first/last slides.
  - "content-only" → For dense information slides. Clean heading + bullet points layout, no image needed. Use this when a slide doesn't have a strong visual concept.
  - "timeline" → For chronological sequences, history, or step-by-step processes. Vertical line with milestone cards.
  - "stat-grid" → For slides with 3-4 key metrics or numbers. 2x2 grid of big stats with labels.
  - "comparison" → For comparing two options/approaches side by side with "leftTitle"/"rightTitle" headers.
  - "agenda" → For a contents/overview/roadmap slide. Numbered section list.
  - "quote" → For a testimonial, key quote, or single strong statement. The quotation goes in "heading"; the attribution goes in the first content item.
  - "closing" → For the LAST slide only. Big centered thank-you / final message.`;

const LAYOUT_RULES = `Layout assignment rules:
- Slide 1 MUST use "title-slide"
- If the slide content expresses a single strong statistic, use "big-stat"
- If the slide compares two sides/approaches, use "comparison" (or "two-column") and provide meaningful "leftTitle" and "rightTitle"
- If it's a section transition (usually every 3-4 slides), use "section-divider"
- If a clear visual keyword exists, prefer "bullets-image" over "content-only"
- For chronological or sequential content, use "timeline"
- For 3-4 distinct metrics or numbers, use "stat-grid"
- For a contents/agenda/roadmap overview slide, use "agenda"
- For a single quote or testimonial, use "quote"
- For the FINAL slide, use "closing"
- Avoid using the same layout on 3 consecutive slides — vary visual rhythm across the deck
- Only use "content-only" when no good visual keyword exists`;

const MAX_PDF_PROMPT_CHARS = 18000;

const DECK_GENERATION_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    slides: {
      type: "array",
      items: {
        type: "object",
        properties: {
          slideNumber: { type: "number" },
          heading: { type: "string" },
          content: { type: "array", items: { type: "string" } },
          imageKeyword: { type: "string" },
          layout: { type: "string" },
          leftTitle: { type: "string" },
          rightTitle: { type: "string" },
          sourceFigureId: { type: ["string", "null"] },
          sourceAttachmentId: { type: ["string", "null"] },
        },
        required: ["slideNumber", "heading", "content", "imageKeyword", "layout"],
      },
    },
  },
  required: ["title", "slides"],
};

/**
 * Format extracted/OCR'd PDF pages and analyzed visual figures into a compact
 * grounded prompt payload for deck synthesis.
 */
export function buildPdfPromptContext(pdfContext, userPrompt = "") {
  const fileName = pdfContext?.fileName || "Attached PDF";
  const pages = Array.isArray(pdfContext?.pages) ? pdfContext.pages : [];
  const figures = Array.isArray(pdfContext?.figures)
    ? pdfContext.figures.filter((f) => f && f.shouldInclude !== false)
    : [];

  let docBody = "";
  if (pages.length > 0) {
    const perPageBudget = Math.max(400, Math.floor(MAX_PDF_PROMPT_CHARS / pages.length));
    docBody = pages
      .map((p) => {
        const cleanText = String(p.text || "").replace(/\s+\n/g, "\n").trim();
        const clipped =
          cleanText.length > perPageBudget
            ? `${cleanText.slice(0, perPageBudget)}...`
            : cleanText;
        return `[Page ${p.pageNumber}${p.ocrUsed ? " (OCR)" : ""}]\n${clipped || "(No readable text on this page)"}`;
      })
      .join("\n\n");
  } else if (pdfContext?.documentText) {
    docBody = String(pdfContext.documentText).slice(0, MAX_PDF_PROMPT_CHARS);
  }

  const figureCatalog =
    figures.length > 0
      ? `\n\n[PDF VISUAL FIGURES]\n${figures
          .map((f) => {
            const stats =
              Array.isArray(f.extractedData) && f.extractedData.length > 0
                ? ` | Extracted Data: ${f.extractedData.join("; ")}`
                : "";
            return `- ${f.figureId} (Page ${f.pageNumber}, ${f.kind || "visual"}): ${f.caption || "Embedded image"}${stats}`;
          })
          .join("\n")}`
      : "";

  const directive = userPrompt?.trim()
    ? `User Instructions: ${userPrompt.trim()}\n\n`
    : "User Instructions: Transform this PDF document into a clear, well-structured presentation with accurate headings, key takeaways, and matching visuals.\n\n";

  return `${directive}Source Document: "${fileName}"\n\n[DOCUMENT CONTENT]\n${docBody}${figureCatalog}`;
}

function parseDeckJson(raw) {
  const cleanRaw = String(raw || "").replace(/```json|```/gi, "").trim();
  try {
    return JSON.parse(cleanRaw);
  } catch {
    const first = cleanRaw.indexOf("{");
    const last = cleanRaw.lastIndexOf("}");
    if (first !== -1 && last > first) {
      return JSON.parse(cleanRaw.slice(first, last + 1));
    }
    throw new Error("Model output was not valid JSON.");
  }
}

export async function generateWithGroq({
  audience,
  prompt,
  scenario,
  slides,
  textAmount,
  theme,
  tone = "neutral",
  mode = "generate",
  pdfContext = null,
  images = null,
  customModelConfig = null,
  allowLocalCli = null,
  signal = null,
}) {
  let textAmountGuideline = "";
  if (textAmount === "minimal") {
    textAmountGuideline = "Exactly 1-2 bullet points per slide. Each point must be a single short sentence (max 8 words). Very brief.";
  } else if (textAmount === "concise") {
    textAmountGuideline = "Exactly 2-3 bullet points per slide. Each point must be a clean, direct sentence (10-15 words).";
  } else if (textAmount === "detailed") {
    textAmountGuideline = "Exactly 3-4 bullet points per slide. Each point must be a complete, well-formed, highly informative sentence providing clear context.";
  } else if (textAmount === "extensive") {
    textAmountGuideline = "Exactly 4-6 rich bullet points per slide. Each point must contain 2-3 detailed, descriptive sentences with comprehensive explanations, facts, or technical details.";
  } else {
    textAmountGuideline = `Follow text density level: ${textAmount}`;
  }

  const themeBrief = buildThemeBrief(theme);
  const hasPdf = Boolean(pdfContext && (pdfContext.pages?.length || pdfContext.documentText));
  const validImages = Array.isArray(images)
    ? images.filter((img) => img && typeof img.dataUrl === "string" && img.dataUrl.startsWith("data:image/"))
    : [];
  const hasImages = validImages.length > 0;

  const sharedRules = `Rules:
- CRITICAL: The "slides" array MUST contain EXACTLY ${slides} slide objects. Not one more, not one less.
- CRITICAL: slideNumber values MUST be sequential integers from 1 to ${slides} with no gaps and no duplicates.
- Text density guideline = ${textAmountGuideline}
- Theme brief = ${themeBrief || theme || "unspecified"}
- Tone = ${tone}
- Audience = ${audience || "general"}
- Scenario = ${scenario || "educational"}
- ABSOLUTELY NO markdown
- STRICTLY NO explanations, just the JSON object`;

  const pdfSchemaNote = hasPdf
    ? `
- "sourceFigureId": Optional string ID (e.g. "FIG-1") from [PDF VISUAL FIGURES] when that PDF visual directly illustrates this slide, or null when stock photography is more appropriate. Prefer assigning PDF figures to "bullets-image", "title-slide", or "section-divider" slides so SlideOS can mimic them in the client theme; for "chart" figures with Extracted Data, turn key metrics into "stat-grid", "big-stat", or "comparison" slides.`
    : "";

  const pdfGroundingRules = hasPdf
    ? `
PDF Grounding Rules:
- Base slide headings, facts, statistics, and narrative flow faithfully on [DOCUMENT CONTENT] and [PDF VISUAL FIGURES].
- Synthesize clear section headings rather than dumping raw paragraphs; do not invent facts absent from the PDF.
- Act as an autonomous visual director: assign "sourceFigureId" whenever a PDF visual should be mimicked for the slide, and set "sourceFigureId": null with a crisp "imageKeyword" whenever a stock photo fits better.`
    : "";

  const imageSchemaNote = hasImages
    ? `
- "sourceAttachmentId": Optional string ID (e.g. "${validImages[0]?.id}") from [USER ATTACHED IMAGES] when that exact user image should appear directly on the slide, or null when a stock photo is preferred.`
    : "";

  const imageGroundingRules = hasImages
    ? `
Attached Image Rules:
- Inspect every attached image carefully: extract any headings, charts, metrics, diagrams, or UI elements visible in the image(s) and build structured slides from them.
- If a user-attached image works well directly as a slide visual, set "sourceAttachmentId" to its ID; otherwise set "sourceAttachmentId": null with a crisp "imageKeyword".`
    : "";

  const isRemix = mode === "remix";
  const systemPrompt = isRemix
    ? `You are a professional presentation designer redesigning an existing presentation. The user message contains the existing presentation as a compact outline.

Redesign rules:
- Keep the SAME number of slides.
- Preserve the core meaning and information of every slide's content.
- Re-express the copy in a fresh, sharper way (same ideas, new wording).
- Reassign "layout" per the layout rules below based on each slide's purpose.
- Provide fresh, specific "imageKeyword" values for every slide.

Return STRICT JSON ONLY in this format (IMPORTANT: "slides" must contain EXACTLY ${slides} objects):
{
  "title": string,
  "slides": [
    {
      "slideNumber": number,
      "heading": string,
      "content": string[],
      "imageKeyword": string,
      "layout": string,
      "leftTitle"?: string,
      "rightTitle"?: string
    }
  ]
}

${FIELD_DEFINITIONS}

${LAYOUT_RULES}

${sharedRules}`
    : `You are a professional PowerPoint presentation generator that outputs rich, structured JSON.

Return STRICT JSON ONLY in this format (IMPORTANT: "slides" must contain EXACTLY ${slides} objects):
{
  "title": string,
  "slides": [
    {
      "slideNumber": number,
      "heading": string,
      "content": string[],
      "imageKeyword": string,
      "layout": string,
      "leftTitle"?: string,
      "rightTitle"?: string${hasPdf ? ',\n      "sourceFigureId": string | null' : ""}${hasImages ? ',\n      "sourceAttachmentId": string | null' : ""}
    }
  ]
}

${FIELD_DEFINITIONS}${pdfSchemaNote}${imageSchemaNote}

${LAYOUT_RULES}${pdfGroundingRules}${imageGroundingRules}

${sharedRules}`;

  const imageCatalogText = hasImages
    ? `\n\n[USER ATTACHED IMAGES]\n${validImages.map((img) => `- id="${img.id}" name="${img.name || "image"}"`).join("\n")}`
    : "";

  const userMessage = isRemix
    ? prompt
    : hasPdf
      ? `${buildPdfPromptContext(pdfContext, prompt)}${imageCatalogText}`
      : hasImages
        ? `${prompt?.trim() ? `Topic / Instructions: ${prompt.trim()}` : "Create a clear, engaging presentation based on the attached image(s)."}${imageCatalogText}`
        : `Topic: ${prompt}`;

  const llmUserMessage = hasImages
    ? { role: "user", content: userMessage, attachments: validImages }
    : { role: "user", content: userMessage };

  try {
    const result = await invokeLLM({
      providerConfig: customModelConfig,
      systemPrompt,
      messages: [llmUserMessage],
      jsonSchema: DECK_GENERATION_SCHEMA,
      jsonMode: true,
      temperature: 0.7,
      // Adaptive output cap sized to the deck so a large deck (15+ slides)
      // is never truncated mid-JSON by default completion limits.
      maxTokens: Math.min(8192, 1024 + Number(slides) * 256),
      stream: false,
      signal,
      allowLocalCli,
    });

    const parsed = parseDeckJson(result.content);
    return normalizeSlideCount(parsed, slides);
  } catch (err) {
    console.error("Groq API error:", err.message || err);
    throw err;
  }
}

// Single source of truth for slide count. LLMs routinely under-report slide
// counts even when the prompt demands them; the requested `slides` value is the
// contract, so trim any extras and pad short decks (cycling existing slides)
// until the array is EXACTLY `targetCount` long, renumbering sequentially.
// This guarantees the pipeline can never return the wrong number of slides.
export function normalizeSlideCount(deck, targetCount) {
  if (!deck || !Array.isArray(deck.slides)) return deck;

  const target = Math.max(1, Math.min(20, Number(targetCount) || deck.slides.length));

  let slides = deck.slides.slice(0, target);
  if (slides.length === 0) {
    slides = [{ heading: "Introduction", content: ["Key points"], imageKeyword: "presentation", layout: "content-only" }];
  }
  while (slides.length < target) {
    const src = deck.slides[slides.length % deck.slides.length] || slides[slides.length - 1];
    slides.push({
      ...src,
      heading: `${src.heading || "Key Point"} (continued)`,
    });
  }
  slides = slides.map((slide, i) => ({ ...slide, slideNumber: i + 1 }));

  return { ...deck, slides };
}
