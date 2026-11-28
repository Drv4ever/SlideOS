import { getCustomModelConfig } from "./agentService";
import { runClientOcrFallback } from "../utils/pdfProcessor";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";

const getHeaders = () => {
  const token = localStorage.getItem("token");
  const headers = { "Content-Type": "application/json" };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
};

/**
 * Analyze an extracted PDF via backend Groq Vision (for scanned OCR + figure mimic prompts),
 * automatically falling back to client-side Tesseract.js OCR if Vision is unavailable.
 */
export async function analyzePdfAttachment(extractedPdf, { onProgress } = {}) {
  const {
    fileName,
    totalPages,
    processedPages,
    truncated,
    pages = [],
    scannedPages = [],
    figures = [],
    pageTextsByNumber = {},
  } = extractedPdf || {};

  let ocrPages = [];
  let analyzedFigures = [];
  let visionAvailable = true;

  if (scannedPages.length > 0 || figures.length > 0) {
    onProgress?.({ stage: "vision", current: 1, total: 1 });
    const customModelConfig = getCustomModelConfig();

    try {
      const res = await fetch(`${API_BASE_URL}/pdf/analyze`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          scannedPages,
          figures,
          pageTextsByNumber,
          customModelConfig,
        }),
      });

      if (res.ok) {
        const json = await res.json();
        const data = json?.data || {};
        visionAvailable = data.visionAvailable !== false;
        ocrPages = Array.isArray(data.ocrPages) ? data.ocrPages : [];
        analyzedFigures = Array.isArray(data.figures) ? data.figures : [];
      } else {
        visionAvailable = false;
      }
    } catch (err) {
      console.warn("Vision PDF analyze failed, falling back:", err.message);
      visionAvailable = false;
    }

    if (!visionAvailable && scannedPages.length > 0) {
      ocrPages = await runClientOcrFallback(scannedPages, onProgress);
    }
  }

  const ocrByPage = new Map(ocrPages.map((p) => [p.pageNumber, p]));
  let ocrCount = 0;

  const mergedPages = pages.map((page) => {
    const ocr = ocrByPage.get(page.pageNumber);
    if (ocr && ocr.text) {
      ocrCount++;
      const combined = page.text ? `${page.text}\n${ocr.text}` : ocr.text;
      return {
        ...page,
        text: combined.trim(),
        ocrUsed: true,
        detectedHeadings: ocr.detectedHeadings || [],
      };
    }
    return page;
  });

  const analysisByFigureId = new Map(analyzedFigures.map((f) => [f.figureId, f]));
  const mergedFigures = figures
    .map((fig) => {
      const meta = analysisByFigureId.get(fig.figureId) || {};
      return {
        ...fig,
        kind: meta.kind || "illustration",
        shouldInclude: meta.shouldInclude !== false,
        caption: meta.caption || `Visual from page ${fig.pageNumber}`,
        extractedData: Array.isArray(meta.extractedData) ? meta.extractedData : [],
        mimicPrompt:
          meta.mimicPrompt ||
          `Clean modern presentation visual inspired by page ${fig.pageNumber}`,
      };
    })
    .filter((f) => f.shouldInclude !== false);

  return {
    fileName,
    totalPages,
    processedPages,
    truncated,
    pages: mergedPages,
    figures: mergedFigures,
    ocrCount,
    visionAvailable,
  };
}
