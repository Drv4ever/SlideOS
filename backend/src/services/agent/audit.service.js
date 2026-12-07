import { invokeLLM } from "../llm/llmRouter.service.js";
import { SLIDEOS_LAYOUTS } from "./agentTools.js";

/**
 * Deck Auditor & "Pitch Doctor" Service
 *
 * Analyzes presentation structure, narrative rhythm, layout diversity,
 * and text density. Generates a composite score (0-100) and actionable 1-click fixes.
 */
export function auditDeckStructure(deck = {}) {
  const slides = Array.isArray(deck.slides) ? deck.slides : [];
  const total = slides.length;

  if (total === 0) {
    return {
      score: 50,
      pacingScore: 50,
      visualScore: 50,
      densityScore: 50,
      feedback: ["Presentation is empty. Add slides to perform a thorough audit."],
      personas: {
        investor: "The deck has no content yet.",
        executive: "Please add slides to review narrative flow.",
      },
      recommendedFixes: [],
    };
  }

  // 1. Layout Diversity Metric
  const layoutCounts = {};
  slides.forEach((s) => {
    const layout = s.layout || s.layoutPattern || "content-only";
    layoutCounts[layout] = (layoutCounts[layout] || 0) + 1;
  });

  const uniqueLayouts = Object.keys(layoutCounts).length;
  const repetitiveLayouts = Object.values(layoutCounts).some((count) => count > 3 && total > 4);
  const visualScore = Math.min(100, Math.round((uniqueLayouts / Math.min(total, 6)) * 100));

  // 2. Text Density Metric
  let denseSlideCount = 0;
  let sparseSlideCount = 0;
  slides.forEach((s) => {
    const bullets = Array.isArray(s.content) ? s.content : [];
    if (bullets.length > 5) denseSlideCount++;
    if (bullets.length <= 1 && s.layout !== "big-stat" && s.layout !== "quote" && s.layout !== "title-slide") {
      sparseSlideCount++;
    }
  });

  const densityPenalty = denseSlideCount * 12 + sparseSlideCount * 8;
  const densityScore = Math.max(40, 100 - densityPenalty);

  // 3. Narrative Pacing Metric
  const hasTitle = slides[0]?.layout === "title-slide" || /welcome|intro|title/i.test(slides[0]?.heading || "");
  const hasClosing = slides[total - 1]?.layout === "closing" || /thank|close|next step|contact/i.test(slides[total - 1]?.heading || "");
  let pacingScore = 80;
  if (hasTitle) pacingScore += 10;
  if (hasClosing) pacingScore += 10;
  if (total < 3) pacingScore = Math.min(pacingScore, 60);

  // Composite Score
  const score = Math.round(visualScore * 0.35 + densityScore * 0.35 + pacingScore * 0.3);

  // Feedback points
  const feedback = [];
  if (repetitiveLayouts) {
    feedback.push("Visual Monotony: Several slides share the same layout back-to-back. Consider introducing comparison or timeline slides.");
  }
  if (denseSlideCount > 0) {
    feedback.push(`Text Overload: ${denseSlideCount} slide(s) have more than 5 bullet points, reducing audience retention.`);
  }
  if (!hasTitle) {
    feedback.push("Missing Opening: Slide 1 does not use a hero 'title-slide' layout.");
  }
  if (!hasClosing && total >= 4) {
    feedback.push("Missing Call-to-Action: The final slide does not use a clear 'closing' layout.");
  }
  if (feedback.length === 0) {
    feedback.push("Outstanding structure! Pacing, layout diversity, and density are well balanced.");
  }

  // Persona Reviews
  const personas = {
    investor: score >= 80
      ? "Strong presentation flow. The narrative is concise, scannable, and quickly highlights high-impact takeaways."
      : "The deck feels somewhat cluttered. Pitch decks need bold numbers and clear action titles rather than walls of text.",
    executive: score >= 75
      ? "Good TL;DR factor. Key slides lead with strong headlines that make the decision-making takeaways obvious."
      : "Too much operational detail upfront. Push secondary points into speaker notes and lead with the bottom line.",
  };

  // Recommended 1-Click Fixes
  const recommendedFixes = [];

  if (repetitiveLayouts || visualScore < 75) {
    const targetIdx = slides.findIndex(
      (s, idx) => idx > 0 && idx < total - 1 && (s.layout === "content-only" || s.layout === "bullets-image")
    );
    if (targetIdx !== -1) {
      recommendedFixes.push({
        id: "diversify_layouts",
        title: "Diversify Repetitive Layouts",
        description: `Convert Slide ${targetIdx + 1} into a structured 'stat-grid' layout to break visual fatigue.`,
        actions: [
          {
            type: "change_layout",
            params: { slideIndex: targetIdx, layout: "stat-grid" },
          },
        ],
      });
    }
  }

  const passiveIndex = slides.findIndex(
    (s) => s.heading && !s.heading.includes(":") && s.heading.split(" ").length <= 2
  );
  if (passiveIndex !== -1) {
    const original = slides[passiveIndex].heading;
    recommendedFixes.push({
      id: "action_titles",
      title: "Enhance Slide Headline (Action Title)",
      description: `Transform passive title "${original}" on Slide ${passiveIndex + 1} into an active takeaway.`,
      actions: [
        {
          type: "update_slide",
          params: {
            slideIndex: passiveIndex,
            heading: `Accelerating Growth Through ${original}`,
          },
        },
      ],
    });
  }

  const missingNotesIndex = slides.findIndex((s) => !s.speakerNotes || s.speakerNotes.trim() === "");
  if (missingNotesIndex !== -1) {
    recommendedFixes.push({
      id: "speaker_notes",
      title: "Generate Presenter Talking Points",
      description: `Create presenter notes for Slide ${missingNotesIndex + 1} so you never lose your train of thought.`,
      actions: [
        {
          type: "generate_speaker_notes",
          params: {
            slideIndex: missingNotesIndex,
            notes: `Highlight the primary takeaway on Slide ${missingNotesIndex + 1}: focus on business outcomes and pause for questions before proceeding.`,
          },
        },
      ],
    });
  }

  return {
    score,
    pacingScore,
    visualScore,
    densityScore,
    feedback,
    personas,
    recommendedFixes,
  };
}

/**
 * Optionally enrich heuristic deck audit with LLM-generated persona critiques
 * and context-aware 1-click SlideOS actions.
 */
export async function auditDeckWithAI({
  deck = {},
  customModelConfig = null,
  includeAiFixes = false,
  allowLocalCli = null,
  signal = null,
} = {}) {
  const baseline = auditDeckStructure(deck);
  const slides = Array.isArray(deck.slides) ? deck.slides : [];

  if (!includeAiFixes || slides.length === 0) {
    return baseline;
  }

  const compactSlides = slides
    .map((s, idx) => `Slide ${idx + 1} (index ${idx}, layout=${s.layout || "content-only"}): "${s.heading || "Untitled"}" | bullets=${JSON.stringify(s.content || [])}`)
    .join("\n");

  const systemPrompt = `You are Pitch Doctor, an executive presentation reviewer.
Analyze the deck and return STRICT JSON ONLY:
{
  "feedback": ["2-4 concise, specific diagnostic observations"],
  "personas": {
    "investor": "2-sentence VC investor critique referencing specific slides",
    "executive": "2-sentence C-suite executive critique referencing specific slides"
  },
  "recommendedFixes": [
    {
      "id": "unique_fix_id",
      "title": "Short fix title",
      "description": "What this 1-click fix improves",
      "actions": [
        {
          "type": "update_slide" | "change_layout" | "set_column_titles" | "generate_speaker_notes",
          "params": { ... }
        }
      ]
    }
  ]
}
Allowed layouts: ${SLIDEOS_LAYOUTS.join(", ")}.
Always use 0-based slideIndex within 0..${slides.length - 1}.`;

  try {
    const result = await invokeLLM({
      providerConfig: customModelConfig,
      systemPrompt,
      messages: [{ role: "user", content: `Deck Title: ${deck.title || "Untitled"}\n\n${compactSlides}` }],
      temperature: 0.3,
      jsonMode: true,
      signal,
      allowLocalCli,
    });

    const clean = String(result?.content || "").replace(/```json|```/gi, "").trim();
    const first = clean.indexOf("{");
    const last = clean.lastIndexOf("}");
    const parsed = JSON.parse(first !== -1 && last > first ? clean.slice(first, last + 1) : clean);

    const validFixes = Array.isArray(parsed.recommendedFixes)
      ? parsed.recommendedFixes.filter((f) => f && f.title && Array.isArray(f.actions) && f.actions.length > 0)
      : [];

    return {
      ...baseline,
      aiPowered: true,
      provider: result.provider,
      model: result.model,
      feedback: Array.isArray(parsed.feedback) && parsed.feedback.length ? parsed.feedback : baseline.feedback,
      personas: {
        investor: parsed.personas?.investor || baseline.personas.investor,
        executive: parsed.personas?.executive || baseline.personas.executive,
      },
      recommendedFixes: validFixes.length > 0 ? validFixes : baseline.recommendedFixes,
    };
  } catch (err) {
    console.warn("Deep AI audit fell back to heuristics:", err.message);
    return {
      ...baseline,
      aiPowered: false,
      aiFallbackReason: err.message,
    };
  }
}
