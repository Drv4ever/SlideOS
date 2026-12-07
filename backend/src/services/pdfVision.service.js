import { providerSupportsVision, normalizeProviderConfig } from "./llm/llmRouter.service.js";

const DEFAULT_VISION_MODEL = "qwen/qwen3.8-27b";
const DEFAULT_GROQ_BASE_URL = "https://api.groq.com/openai/v1";
const MAX_IMAGES_PER_BATCH = 5;

/**
 * Resolve vision-capable endpoint credentials from custom config or environment.
 * Text-only CLIs fall back transparently to Groq / Gemini vision when configured.
 */
export function resolveVisionConfig(customModelConfig = null) {
  const canUseCustomForVision = customModelConfig ? providerSupportsVision(customModelConfig) : false;
  const effectiveCustom = canUseCustomForVision ? normalizeProviderConfig(customModelConfig) : null;

  const apiKey = effectiveCustom?.apiKey || process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY;
  const fallbackBase =
    !process.env.GROQ_API_KEY && process.env.GEMINI_API_KEY
      ? "https://generativelanguage.googleapis.com/v1beta/openai"
      : DEFAULT_GROQ_BASE_URL;
  const baseUrl = (effectiveCustom?.baseUrl || fallbackBase).replace(/\/$/, "");
  const isLocal = baseUrl.includes("localhost") || baseUrl.includes("127.0.0.1");

  if (!apiKey && !isLocal) {
    return null;
  }

  // If custom config points to Groq (or uses the text-only default model),
  // swap to Groq's multimodal vision model so image_url inputs succeed.
  const configuredModel = effectiveCustom?.model;
  const isGroqHost = baseUrl.includes("api.groq.com");
  const isGeminiHost = baseUrl.includes("generativelanguage.googleapis.com");
  const model = isGroqHost
    ? DEFAULT_VISION_MODEL
    : configuredModel || (isGeminiHost ? "gemini-2.5-flash" : DEFAULT_VISION_MODEL);

  return { apiKey, baseUrl, model };
}

/**
 * Chunk an array into fixed-size batches.
 */
function chunkArray(items, size) {
  const batches = [];
  for (let i = 0; i < items.length; i += size) {
    batches.push(items.slice(i, i + size));
  }
  return batches;
}

/**
 * Defensively parse a JSON object returned by a chat completion endpoint.
 */
export function parseVisionJson(rawText, fallback = {}) {
  if (!rawText || typeof rawText !== "string") return fallback;
  const clean = rawText.replace(/```json/gi, "").replace(/```/g, "").trim();
  try {
    return JSON.parse(clean);
  } catch {
    const first = clean.indexOf("{");
    const last = clean.lastIndexOf("}");
    if (first !== -1 && last > first) {
      try {
        return JSON.parse(clean.slice(first, last + 1));
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

async function callVisionModel({ config, systemPrompt, userContent }) {
  const res = await fetch(`${config.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
    },
    body: JSON.stringify({
      model: config.model,
      temperature: 0.2,
      max_tokens: 4096,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userContent },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Vision API failed (${res.status}): ${errText}`);
  }

  const data = await res.json();
  return parseVisionJson(data?.choices?.[0]?.message?.content, {});
}

/**
 * Run multimodal Vision OCR on scanned PDF page images.
 */
export async function ocrScannedPages({ scannedPages = [], config }) {
  if (!scannedPages.length) return [];

  const systemPrompt = `You are a precise document OCR engine.
Transcribe every readable heading, paragraph, list item, caption, and table value from each PDF page image in natural reading order.
Return STRICT JSON ONLY:
{
  "pages": [
    {
      "pageNumber": number,
      "text": string,
      "detectedHeadings": string[]
    }
  ]
}`;

  const batches = chunkArray(scannedPages, MAX_IMAGES_PER_BATCH);
  const results = await Promise.all(
    batches.map(async (batch) => {
      const userContent = [
        {
          type: "text",
          text: `Transcribe these ${batch.length} scanned PDF page(s). Match each output item to its exact pageNumber: ${batch.map((p) => p.pageNumber).join(", ")}.`,
        },
        ...batch.flatMap((page) => [
          { type: "text", text: `--- Page ${page.pageNumber} ---` },
          { type: "image_url", image_url: { url: page.imageDataUrl } },
        ]),
      ];

      const parsed = await callVisionModel({ config, systemPrompt, userContent });
      const pages = Array.isArray(parsed?.pages) ? parsed.pages : [];
      return pages.map((p, idx) => ({
        pageNumber: Number(p.pageNumber) || batch[idx]?.pageNumber,
        text: typeof p.text === "string" ? p.text.trim() : "",
        detectedHeadings: Array.isArray(p.detectedHeadings) ? p.detectedHeadings : [],
      }));
    })
  );

  return results.flat();
}

/**
 * Inspect extracted PDF figures and synthesize visual mimicry prompts & structured insights.
 */
export async function analyzePdfFigures({
  figures = [],
  pageTextsByNumber = {},
  config,
}) {
  if (!figures.length) return [];

  const systemPrompt = `You are a visual analyst and art director for presentation design.
For each extracted PDF figure image:
1. Classify "kind" as one of: "photo", "illustration", "diagram", "chart", "ui-mockup", "decorative".
2. Set "shouldInclude" to false if the image is merely a tiny logo, watermark, solid color strip, decorative line, or unreadable artifact; otherwise true.
3. Write a concise 1-sentence factual "caption".
4. If "kind" is "chart" or "diagram", extract up to 5 key metrics, labels, or relationships into "extractedData" (string[]). Otherwise [].
5. Write "mimicPrompt" (25-45 words): a clean, high-craft AI image generation prompt that visually mimics this figure's subject, composition, perspective, lighting, and palette for a 16:9 presentation slide. Do NOT ask the image generator to render small legible text or cluttered labels inside the image.

Return STRICT JSON ONLY:
{
  "figures": [
    {
      "figureId": string,
      "kind": string,
      "shouldInclude": boolean,
      "caption": string,
      "extractedData": string[],
      "mimicPrompt": string
    }
  ]
}`;

  const batches = chunkArray(figures, MAX_IMAGES_PER_BATCH);
  const results = await Promise.all(
    batches.map(async (batch) => {
      const userContent = [
        {
          type: "text",
          text: `Analyze these ${batch.length} extracted PDF figure(s) and return matching figureId values.`,
        },
        ...batch.flatMap((fig) => {
          const contextSnippet = String(pageTextsByNumber[fig.pageNumber] || "")
            .replace(/\s+/g, " ")
            .slice(0, 300);
          return [
            {
              type: "text",
              text: `Figure ${fig.figureId} (from Page ${fig.pageNumber}${contextSnippet ? `, page context: "${contextSnippet}"` : ""}):`,
            },
            { type: "image_url", image_url: { url: fig.dataUrl } },
          ];
        }),
      ];

      const parsed = await callVisionModel({ config, systemPrompt, userContent });
      const analyzed = Array.isArray(parsed?.figures) ? parsed.figures : [];
      const byId = new Map(analyzed.map((item) => [item.figureId, item]));

      return batch.map((fig) => {
        const match = byId.get(fig.figureId) || {};
        return {
          figureId: fig.figureId,
          pageNumber: fig.pageNumber,
          kind: match.kind || "illustration",
          shouldInclude: match.shouldInclude !== false,
          caption: match.caption || `Visual from page ${fig.pageNumber}`,
          extractedData: Array.isArray(match.extractedData) ? match.extractedData : [],
          mimicPrompt:
            match.mimicPrompt ||
            `Clean modern editorial visual representing ${match.caption || `concept from page ${fig.pageNumber}`}, high resolution, balanced composition`,
        };
      });
    })
  );

  return results.flat();
}

function buildVisionUnavailableResult(figures = []) {
  return {
    visionAvailable: false,
    ocrPages: [],
    figures: figures.map((f) => ({
      figureId: f.figureId,
      pageNumber: f.pageNumber,
      kind: "illustration",
      shouldInclude: true,
      caption: `Visual from page ${f.pageNumber}`,
      extractedData: [],
      mimicPrompt: `Clean modern presentation visual inspired by page ${f.pageNumber}`,
    })),
  };
}

/**
 * Run Vision OCR + Figure Mimicry analysis on preprocessed PDF pages and figures.
 */
export async function analyzePdfContent({
  scannedPages = [],
  figures = [],
  pageTextsByNumber = {},
  customModelConfig = null,
}) {
  const config = resolveVisionConfig(customModelConfig);
  if (!config) {
    return buildVisionUnavailableResult(figures);
  }

  try {
    const [ocrPages, analyzedFigures] = await Promise.all([
      ocrScannedPages({ scannedPages, config }),
      analyzePdfFigures({ figures, pageTextsByNumber, config }),
    ]);

    return {
      visionAvailable: true,
      ocrPages,
      figures: analyzedFigures,
    };
  } catch (err) {
    console.warn("Vision PDF analysis failed, falling back to client OCR:", err.message);
    return buildVisionUnavailableResult(figures);
  }
}
