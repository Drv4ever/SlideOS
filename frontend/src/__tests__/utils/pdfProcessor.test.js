import { describe, test, expect, vi, beforeEach } from "vitest";
import {
  validatePdfFile,
  formatTextItems,
  extractPdfPayload,
  MAX_PDF_BYTES,
} from "../../utils/pdfProcessor";

describe("pdfProcessor", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("validatePdfFile", () => {
    test("rejects non-PDF files", () => {
      const file = new File(["hello"], "notes.txt", { type: "text/plain" });
      expect(validatePdfFile(file)).toContain("valid PDF");
    });

    test("rejects oversized PDFs", () => {
      const bigFile = { name: "huge.pdf", type: "application/pdf", size: MAX_PDF_BYTES + 1 };
      expect(validatePdfFile(bigFile)).toContain("too large");
    });

    test("accepts valid PDF files", () => {
      const file = new File(["%PDF"], "deck.pdf", { type: "application/pdf" });
      expect(validatePdfFile(file)).toBeNull();
    });
  });

  describe("formatTextItems", () => {
    test("groups text items into lines by Y coordinate", () => {
      const items = [
        { str: "Quarterly", transform: [1, 0, 0, 1, 10, 700] },
        { str: "Report", transform: [1, 0, 0, 1, 80, 700] },
        { str: "Revenue grew 40%", transform: [1, 0, 0, 1, 10, 670] },
      ];
      expect(formatTextItems(items)).toBe("Quarterly Report\nRevenue grew 40%");
    });
  });

  describe("extractPdfPayload", () => {
    test("extracts digital text and detects scanned pages via injected pdfjs", async () => {
      const fakeCtx = {
        drawImage: vi.fn(),
        putImageData: vi.fn(),
      };
      const fakeCanvas = {
        width: 0,
        height: 0,
        getContext: () => fakeCtx,
        toDataURL: () => "data:image/jpeg;base64,MOCKJPEG",
      };
      vi.spyOn(document, "createElement").mockImplementation((tag) => {
        if (tag === "canvas") return fakeCanvas;
        return document.createElement(tag);
      });

      const fakePdfDoc = {
        numPages: 2,
        getPage: vi.fn(async (n) => {
          if (n === 1) {
            return {
              getTextContent: async () => ({
                items: [
                  {
                    str: "Executive Summary with plenty of readable digital text for testing.",
                    transform: [1, 0, 0, 1, 10, 700],
                  },
                ],
              }),
              getOperatorList: async () => ({ fnArray: [], argsArray: [] }),
            };
          }
          return {
            getTextContent: async () => ({ items: [] }),
            getViewport: ({ scale }) => ({ width: 600 * scale, height: 800 * scale }),
            render: () => ({ promise: Promise.resolve() }),
            getOperatorList: async () => ({ fnArray: [], argsArray: [] }),
          };
        }),
      };

      const pdfjsOverride = {
        OPS: { paintImageXObject: 85, paintJpegXObject: 82 },
        getDocument: () => ({ promise: Promise.resolve(fakePdfDoc) }),
      };

      const file = {
        name: "report.pdf",
        type: "application/pdf",
        size: 1024,
        arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
      };

      const res = await extractPdfPayload(file, { pdfjsOverride });

      expect(res.fileName).toBe("report.pdf");
      expect(res.totalPages).toBe(2);
      expect(res.pages[0].needsOcr).toBe(false);
      expect(res.pages[1].needsOcr).toBe(true);
      expect(res.scannedPages).toEqual([
        { pageNumber: 2, imageDataUrl: "data:image/jpeg;base64,MOCKJPEG" },
      ]);
    });
  });
});
