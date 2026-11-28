import { analyzePdfContent } from "../services/pdfVision.service.js";

const MAX_SCANNED_PAGES = 20;
const MAX_FIGURES = 12;

function isValidImageDataUrl(val) {
  return (
    typeof val === "string" &&
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(val)
  );
}

/**
 * Validate and execute multimodal Vision OCR + figure analysis for an attached PDF.
 */
export async function analyzePdf(req, res) {
  try {
    const {
      scannedPages = [],
      figures = [],
      pageTextsByNumber = {},
      customModelConfig = null,
    } = req.body || {};

    if (!Array.isArray(scannedPages) || !Array.isArray(figures)) {
      return res.status(400).json({
        success: false,
        error: "scannedPages and figures must be arrays.",
      });
    }

    if (scannedPages.length > MAX_SCANNED_PAGES) {
      return res.status(400).json({
        success: false,
        error: `Too many scanned pages. Maximum ${MAX_SCANNED_PAGES} pages per analysis request.`,
      });
    }

    if (figures.length > MAX_FIGURES) {
      return res.status(400).json({
        success: false,
        error: `Too many figures. Maximum ${MAX_FIGURES} figures per analysis request.`,
      });
    }

    for (const page of scannedPages) {
      if (!page?.pageNumber || !isValidImageDataUrl(page.imageDataUrl)) {
        return res.status(400).json({
          success: false,
          error: "Each scannedPage must include a valid pageNumber and base64 imageDataUrl.",
        });
      }
    }

    for (const fig of figures) {
      if (!fig?.figureId || !fig?.pageNumber || !isValidImageDataUrl(fig.dataUrl)) {
        return res.status(400).json({
          success: false,
          error: "Each figure must include figureId, pageNumber, and a valid base64 dataUrl.",
        });
      }
    }

    if (scannedPages.length === 0 && figures.length === 0) {
      return res.status(200).json({
        success: true,
        data: { visionAvailable: true, ocrPages: [], figures: [] },
      });
    }

    const result = await analyzePdfContent({
      scannedPages,
      figures,
      pageTextsByNumber,
      customModelConfig,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error("PDF ANALYZE ERROR:", error);
    return res.status(500).json({
      success: false,
      error: "Failed to analyze PDF content.",
      details: error.message,
    });
  }
}
