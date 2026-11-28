export const MAX_PDF_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_PDF_PAGES = 30;
export const MAX_SCANNED_OCR_PAGES = 20;
export const MAX_FIGURES = 12;
const MIN_DIGITAL_CHARS = 40;
const MIN_FIGURE_DIM = 120;

/**
 * Validate an attached File object before parsing.
 */
export function validatePdfFile(file) {
  if (!file) return "No file selected.";
  const isPdfMime = file.type === "application/pdf";
  const isPdfName = typeof file.name === "string" && /\.pdf$/i.test(file.name);
  if (!isPdfMime && !isPdfName) {
    return "Please attach a valid PDF file (.pdf).";
  }
  if (file.size > MAX_PDF_BYTES) {
    return "PDF is too large (max 25 MB).";
  }
  return null;
}

/**
 * Reconstruct readable lines from PDF.js textContent items using Y-coordinate grouping.
 */
export function formatTextItems(items = []) {
  if (!Array.isArray(items) || items.length === 0) return "";
  const lines = [];
  let currentLine = [];
  let lastY = null;

  for (const item of items) {
    const str = typeof item?.str === "string" ? item.str : "";
    if (!str.trim() && !item?.hasEOL) continue;

    const y = Array.isArray(item?.transform) ? item.transform[5] : null;
    if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
      if (currentLine.length) {
        lines.push(currentLine.join(" ").replace(/\s+/g, " ").trim());
        currentLine = [];
      }
    }

    if (str.trim()) currentLine.push(str.trim());
    if (item?.hasEOL) {
      if (currentLine.length) {
        lines.push(currentLine.join(" ").replace(/\s+/g, " ").trim());
        currentLine = [];
      }
      lastY = null;
    } else if (y !== null) {
      lastY = y;
    }
  }

  if (currentLine.length) {
    lines.push(currentLine.join(" ").replace(/\s+/g, " ").trim());
  }

  return lines.filter(Boolean).join("\n");
}

function computePixelSignature(width, height, data) {
  if (!data || !data.length) return `${width}x${height}`;
  const step = Math.max(1, Math.floor(data.length / 24));
  let hash = `${width}x${height}:`;
  for (let i = 0; i < data.length; i += step) {
    hash += data[i].toString(16);
  }
  return hash;
}

function imgObjToDataUrl(imgObj, maxDim = 800, quality = 0.78) {
  if (!imgObj || typeof document === "undefined") return null;
  const width = imgObj.width || imgObj.bitmap?.width || 0;
  const height = imgObj.height || imgObj.bitmap?.height || 0;
  if (width < MIN_FIGURE_DIM || height < MIN_FIGURE_DIM) return null;

  const scale = Math.min(1, maxDim / Math.max(width, height));
  const outW = Math.max(1, Math.round(width * scale));
  const outH = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  if (imgObj.bitmap) {
    ctx.drawImage(imgObj.bitmap, 0, 0, outW, outH);
    return canvas.toDataURL("image/jpeg", quality);
  }

  if (!imgObj.data) return null;

  const srcCanvas = document.createElement("canvas");
  srcCanvas.width = width;
  srcCanvas.height = height;
  const srcCtx = srcCanvas.getContext("2d");
  if (!srcCtx) return null;

  const rgba = new Uint8ClampedArray(width * height * 4);
  const src = imgObj.data;
  const pixelCount = width * height;

  if (src.length === pixelCount * 4) {
    rgba.set(src);
  } else if (src.length === pixelCount * 3) {
    for (let i = 0, j = 0; i < src.length; i += 3, j += 4) {
      rgba[j] = src[i];
      rgba[j + 1] = src[i + 1];
      rgba[j + 2] = src[i + 2];
      rgba[j + 3] = 255;
    }
  } else if (src.length >= pixelCount) {
    for (let i = 0, j = 0; i < pixelCount; i++, j += 4) {
      const v = src[i];
      rgba[j] = v;
      rgba[j + 1] = v;
      rgba[j + 2] = v;
      rgba[j + 3] = 255;
    }
  } else {
    return null;
  }

  const imageData = new ImageData(rgba, width, height);
  srcCtx.putImageData(imageData, 0, 0);
  ctx.drawImage(srcCanvas, 0, 0, outW, outH);
  return canvas.toDataURL("image/jpeg", quality);
}

async function renderPageToDataUrl(page, targetWidth = 1240, quality = 0.72) {
  if (typeof document === "undefined") return null;
  const baseViewport = page.getViewport({ scale: 1 });
  const scale = Math.min(2, Math.max(0.8, targetWidth / Math.max(1, baseViewport.width)));
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  await page.render({ canvasContext: ctx, viewport }).promise;
  return canvas.toDataURL("image/jpeg", quality);
}

async function loadPdfJs(pdfjsOverride) {
  if (pdfjsOverride) return pdfjsOverride;
  const pdfjsLib = await import("pdfjs-dist");
  if (pdfjsLib.GlobalWorkerOptions && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url
    ).href;
  }
  return pdfjsLib;
}

function getImageObjectFromPage(page, objId) {
  try {
    if (page.objs?.has?.(objId)) return page.objs.get(objId);
    return page.objs?.get?.(objId) || null;
  } catch {
    try {
      return page.commonObjs?.get?.(objId) || null;
    } catch {
      return null;
    }
  }
}

/**
 * Parse a PDF in the browser, extracting digital text, rendering scanned pages
 * for OCR, and cropping unique non-trivial embedded figures.
 */
export async function extractPdfPayload(
  file,
  { maxPages = MAX_PDF_PAGES, onProgress, pdfjsOverride } = {}
) {
  const validationError = validatePdfFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const pdfjsLib = await loadPdfJs(pdfjsOverride);
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdfDoc = await loadingTask.promise;

  const totalPages = pdfDoc.numPages;
  const pagesToProcess = Math.min(totalPages, maxPages);
  const pages = [];
  const scannedPages = [];
  const figures = [];
  const pageTextsByNumber = {};
  const seenSignatures = new Set();

  const OPS = pdfjsLib.OPS || {};

  for (let pageNum = 1; pageNum <= pagesToProcess; pageNum++) {
    onProgress?.({
      stage: "parsing",
      current: pageNum,
      total: pagesToProcess,
    });

    const page = await pdfDoc.getPage(pageNum);
    const textContent = await page.getTextContent();
    const pageText = formatTextItems(textContent?.items || []);
    const compactLen = pageText.replace(/\s+/g, "").length;
    const needsOcr = compactLen < MIN_DIGITAL_CHARS;

    pages.push({
      pageNumber: pageNum,
      text: pageText,
      needsOcr,
      ocrUsed: false,
    });
    pageTextsByNumber[pageNum] = pageText;

    if (needsOcr && scannedPages.length < MAX_SCANNED_OCR_PAGES) {
      const imageDataUrl = await renderPageToDataUrl(page);
      if (imageDataUrl) {
        scannedPages.push({ pageNumber: pageNum, imageDataUrl });
      }
    }

    if (figures.length < MAX_FIGURES && typeof page.getOperatorList === "function") {
      try {
        const opList = await page.getOperatorList();
        const fnArr = opList?.fnArray || [];
        const argsArr = opList?.argsArray || [];

        for (let i = 0; i < fnArr.length && figures.length < MAX_FIGURES; i++) {
          const fn = fnArr[i];
          if (
            fn !== OPS.paintImageXObject &&
            fn !== OPS.paintJpegXObject &&
            fn !== OPS.paintImageXObjectRepeat
          ) {
            continue;
          }

          const objId = argsArr[i]?.[0];
          if (!objId) continue;

          const imgObj = getImageObjectFromPage(page, objId);
          if (!imgObj) continue;

          const w = imgObj.width || imgObj.bitmap?.width || 0;
          const h = imgObj.height || imgObj.bitmap?.height || 0;
          if (w < MIN_FIGURE_DIM || h < MIN_FIGURE_DIM) continue;

          const sig = computePixelSignature(w, h, imgObj.data);
          if (seenSignatures.has(sig)) continue;
          seenSignatures.add(sig);

          const dataUrl = imgObjToDataUrl(imgObj);
          if (!dataUrl) continue;

          figures.push({
            figureId: `FIG-${figures.length + 1}`,
            pageNumber: pageNum,
            width: w,
            height: h,
            dataUrl,
          });
        }
      } catch (opErr) {
        console.warn(`Could not inspect figures on page ${pageNum}:`, opErr.message);
      }
    }
  }

  return {
    fileName: file.name,
    fileSize: file.size,
    totalPages,
    processedPages: pagesToProcess,
    truncated: totalPages > pagesToProcess,
    pages,
    scannedPages,
    figures,
    pageTextsByNumber,
  };
}

/**
 * Offline / zero-key WASM OCR fallback using Tesseract.js when Vision OCR is unavailable.
 */
export async function runClientOcrFallback(scannedPages = [], onProgress) {
  if (!Array.isArray(scannedPages) || scannedPages.length === 0) return [];
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng");
  const results = [];

  try {
    for (let i = 0; i < scannedPages.length; i++) {
      const page = scannedPages[i];
      onProgress?.({
        stage: "local-ocr",
        current: i + 1,
        total: scannedPages.length,
      });
      const ret = await worker.recognize(page.imageDataUrl);
      results.push({
        pageNumber: page.pageNumber,
        text: String(ret?.data?.text || "").trim(),
        detectedHeadings: [],
      });
    }
  } finally {
    await worker.terminate();
  }

  return results;
}
