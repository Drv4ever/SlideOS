import { describe, test, expect, vi, beforeEach } from "vitest";
import { analyzePdfAttachment } from "../../services/pdfService";

vi.mock("../../utils/pdfProcessor", () => ({
  runClientOcrFallback: vi.fn(),
}));

import { runClientOcrFallback } from "../../utils/pdfProcessor";

describe("pdfService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn();
  });

  test("skips backend call when PDF has only digital text and no figures", async () => {
    const res = await analyzePdfAttachment({
      fileName: "text.pdf",
      totalPages: 1,
      processedPages: 1,
      truncated: false,
      pages: [{ pageNumber: 1, text: "Digital text content", needsOcr: false }],
      scannedPages: [],
      figures: [],
    });

    expect(global.fetch).not.toHaveBeenCalled();
    expect(res.pages[0].text).toBe("Digital text content");
    expect(res.figures).toEqual([]);
  });

  test("merges Vision OCR text and figure mimicry metadata from /api/pdf/analyze", async () => {
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        data: {
          visionAvailable: true,
          ocrPages: [{ pageNumber: 2, text: "Scanned page text", detectedHeadings: ["Overview"] }],
          figures: [
            {
              figureId: "FIG-1",
              kind: "photo",
              shouldInclude: true,
              caption: "Solar array field",
              extractedData: [],
              mimicPrompt: "Aerial photo of solar panels at golden hour",
            },
            {
              figureId: "FIG-2",
              kind: "decorative",
              shouldInclude: false,
              caption: "Thin footer line",
            },
          ],
        },
      }),
    });

    const res = await analyzePdfAttachment({
      fileName: "mixed.pdf",
      totalPages: 2,
      processedPages: 2,
      truncated: false,
      pages: [
        { pageNumber: 1, text: "Digital page 1", needsOcr: false },
        { pageNumber: 2, text: "", needsOcr: true },
      ],
      scannedPages: [{ pageNumber: 2, imageDataUrl: "data:image/jpeg;base64,AAA" }],
      figures: [
        { figureId: "FIG-1", pageNumber: 1, dataUrl: "data:image/jpeg;base64,BBB" },
        { figureId: "FIG-2", pageNumber: 1, dataUrl: "data:image/jpeg;base64,CCC" },
      ],
    });

    expect(res.ocrCount).toBe(1);
    expect(res.pages[1].text).toBe("Scanned page text");
    expect(res.pages[1].ocrUsed).toBe(true);
    expect(res.figures).toHaveLength(1);
    expect(res.figures[0].mimicPrompt).toContain("solar panels");
  });

  test("falls back to client Tesseract OCR when backend Vision is unavailable", async () => {
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        data: { visionAvailable: false, ocrPages: [], figures: [] },
      }),
    });
    runClientOcrFallback.mockResolvedValueOnce([
      { pageNumber: 1, text: "Local Tesseract OCR text", detectedHeadings: [] },
    ]);

    const res = await analyzePdfAttachment({
      fileName: "scan.pdf",
      totalPages: 1,
      processedPages: 1,
      truncated: false,
      pages: [{ pageNumber: 1, text: "", needsOcr: true }],
      scannedPages: [{ pageNumber: 1, imageDataUrl: "data:image/jpeg;base64,AAA" }],
      figures: [],
    });

    expect(runClientOcrFallback).toHaveBeenCalledTimes(1);
    expect(res.pages[0].text).toBe("Local Tesseract OCR text");
    expect(res.pages[0].ocrUsed).toBe(true);
  });
});
