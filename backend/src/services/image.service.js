import { THEME_CATALOG } from "../utils/themeBrief.js";

const UNSPLASH_API = "https://api.unsplash.com/photos/random";
const POLLINATIONS_BASE = "https://image.pollinations.ai/prompt";

/**
 * Build a 16:9 Pollinations Flux URL that recreates an analyzed PDF figure
 * while harmonizing with the selected SlideOS theme mood.
 */
export function buildMimicImageUrl(mimicPrompt, theme) {
  const themeId = typeof theme === "string" ? theme : theme?.id;
  const themeInfo = THEME_CATALOG[themeId];
  const paletteHint = themeInfo?.mood ? `, visual style: ${themeInfo.mood}` : "";
  const fullPrompt = `${String(mimicPrompt || "clean editorial presentation visual").trim()}${paletteHint}`;
  const params = new URLSearchParams({
    width: "1536",
    height: "864",
    nologo: "true",
    model: "flux",
  });
  return `${POLLINATIONS_BASE}/${encodeURIComponent(fullPrompt)}?${params.toString()}`;
}

function resolvePdfSlideImage(slide, figuresById, imageStrategy, theme) {
  if (!slide?.sourceFigureId || imageStrategy === "stock") return null;
  const fig = figuresById.get(slide.sourceFigureId);
  if (!fig) return null;

  if (imageStrategy === "original" && fig.dataUrl) {
    return {
      url: fig.dataUrl,
      thumb: fig.dataUrl,
      alt: fig.caption || slide.heading || "PDF figure",
      source: "pdf-original",
      sourceFigureId: fig.figureId,
    };
  }

  if (imageStrategy !== "original" && fig.mimicPrompt) {
    const mimicUrl = buildMimicImageUrl(fig.mimicPrompt, theme);
    return {
      url: mimicUrl,
      thumb: mimicUrl,
      alt: fig.caption || slide.heading || "AI mimicked PDF visual",
      source: "ai-mimic",
      mimicPrompt: fig.mimicPrompt,
      sourceFigureId: fig.figureId,
    };
  }

  return null;
}

export async function fetchSlideImages(slides, options = {}) {
  const accessKey = process.env.UNSPLASH_ACCESS_KEY;
  const pdfFigures = Array.isArray(options?.pdfFigures) ? options.pdfFigures : [];
  const imageStrategy = options?.imageStrategy || "mimic";
  const theme = options?.theme;
  const figuresById = new Map(pdfFigures.map((f) => [f.figureId, f]));

  if (!accessKey && pdfFigures.length === 0) {
    console.warn("UNSPLASH_ACCESS_KEY is not defined. Skipping image fetch.");
    return slides.map(() => null);
  }

  const results = [];

  for (const slide of slides) {
    const pdfResolved = resolvePdfSlideImage(slide, figuresById, imageStrategy, theme);
    if (pdfResolved) {
      results.push(pdfResolved);
      continue;
    }

    if (!accessKey) {
      results.push(null);
      continue;
    }

    const keyword = slide.imageKeyword || slide.heading || "presentation";
    try {
      const url = `${UNSPLASH_API}?query=${encodeURIComponent(keyword)}&orientation=landscape&client_id=${accessKey}`;
      const res = await fetch(url);

      if (!res.ok) {
        console.warn(`Unsplash API error for "${keyword}": ${res.status}`);
        results.push(null);
        await delay(100);
        continue;
      }

      const data = await res.json();
      results.push({
        url: data.urls?.regular || null,
        thumb: data.urls?.thumb || null,
        small: data.urls?.small || null,
        alt: data.alt_description || keyword,
        attribution: {
          name: data.user?.name || "Unknown",
          link: data.user?.links?.html || null,
        },
      });
    } catch (err) {
      console.warn(`Unsplash fetch failed for "${keyword}":`, err.message);
      results.push(null);
    }

    await delay(100);
  }

  return results;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
