import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  MAX_CHAT_IMAGES,
  MAX_RAW_IMAGE_BYTES,
  isImageFile,
  validateImageFile,
  extractImagesFromClipboard,
  extractFilesFromDrop,
  processImageFiles,
  stripHeavyImagePayloads,
} from "../../utils/imageAttachment";

describe("imageAttachment utils", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("validates image types and file size limits", () => {
    const validPng = new File([new Uint8Array(100)], "diagram.png", { type: "image/png" });
    const pdfFile = new File([new Uint8Array(100)], "doc.pdf", { type: "application/pdf" });
    const oversized = new File([new Uint8Array(10)], "huge.png", { type: "image/png" });
    Object.defineProperty(oversized, "size", { value: MAX_RAW_IMAGE_BYTES + 1 });

    expect(isImageFile(validPng)).toBe(true);
    expect(isImageFile(pdfFile)).toBe(false);
    expect(validateImageFile(validPng)).toBeNull();
    expect(validateImageFile(pdfFile)).toContain("not a supported image");
    expect(validateImageFile(oversized)).toContain("too large");
  });

  it("extracts pasted image files from clipboardData without duplicates", () => {
    const pastedPng = new File(["img"], "screenshot.png", { type: "image/png" });
    const clipboardData = {
      items: [
        { kind: "string", type: "text/plain", getAsFile: () => null },
        { kind: "file", type: "image/png", getAsFile: () => pastedPng },
      ],
      files: [pastedPng],
    };

    const extracted = extractImagesFromClipboard(clipboardData);
    expect(extracted).toHaveLength(1);
    expect(extracted[0].name).toBe("screenshot.png");
  });

  it("splits dropped files cleanly into pdfs and images", () => {
    const pdf = new File(["pdf"], "deck.pdf", { type: "application/pdf" });
    const jpg = new File(["jpg"], "photo.jpg", { type: "image/jpeg" });
    const txt = new File(["txt"], "notes.txt", { type: "text/plain" });

    const result = extractFilesFromDrop({ files: [pdf, jpg, txt] });
    expect(result.pdfs).toHaveLength(1);
    expect(result.pdfs[0].name).toBe("deck.pdf");
    expect(result.images).toHaveLength(1);
    expect(result.images[0].name).toBe("photo.jpg");
  });

  it("processes and resizes images while enforcing max attachments limit", async () => {
    const origImage = globalThis.Image;
    const origCreateElement = document.createElement.bind(document);

    globalThis.Image = class MockImage {
      constructor() {
        this.naturalWidth = 2000;
        this.naturalHeight = 1000;
      }
      set src(_val) {
        queueMicrotask(() => this.onload?.());
      }
    };

    const fakeCtx = {
      drawImage: vi.fn(),
      fillStyle: "",
      fillRect: vi.fn(),
    };

    vi.spyOn(document, "createElement").mockImplementation((tag) => {
      if (tag === "canvas") {
        return {
          width: 0,
          height: 0,
          getContext: () => fakeCtx,
          toDataURL: (mime) =>
            `data:${mime};base64,MOCKDATA_${fakeCtx.drawImage.mock.calls.length}`,
        };
      }
      return origCreateElement(tag);
    });

    try {
      const files = [
        new File(["a"], "one.png", { type: "image/png" }),
        new File(["b"], "two.jpg", { type: "image/jpeg" }),
        new File(["c"], "three.webp", { type: "image/webp" }),
        new File(["d"], "four.png", { type: "image/png" }),
      ];

      const { added, skippedReasons } = await processImageFiles(files, 0);
      expect(added).toHaveLength(MAX_CHAT_IMAGES);
      expect(added[0].width).toBe(1280);
      expect(added[0].height).toBe(640);
      expect(added[0].dataUrl).toMatch(/^data:image\/(png|jpeg);base64,/);
      expect(added[0].thumbDataUrl).toMatch(/^data:image\//);
      expect(skippedReasons.some((e) => e.includes(`Maximum ${MAX_CHAT_IMAGES}`))).toBe(true);
    } finally {
      globalThis.Image = origImage;
    }
  });

  it("strips heavy dataUrl payloads while keeping lightweight thumbnails for storage", () => {
    const compacted = stripHeavyImagePayloads([
      {
        id: "att-1",
        name: "q4.png",
        mimeType: "image/png",
        width: 1280,
        height: 720,
        dataUrl: "data:image/png;base64,VERY_LARGE_PAYLOAD",
        thumbDataUrl: "data:image/jpeg;base64,SMALL_THUMB",
      },
    ]);

    expect(compacted[0].dataUrl).toBeUndefined();
    expect(compacted[0].thumbDataUrl).toBe("data:image/jpeg;base64,SMALL_THUMB");
    expect(compacted[0].name).toBe("q4.png");
  });
});
