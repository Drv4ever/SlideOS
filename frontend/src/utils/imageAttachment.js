export const MAX_CHAT_IMAGES = 3;
export const MAX_RAW_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB

const SUPPORTED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

const IMAGE_EXT_REGEX = /\.(png|jpe?g|webp|gif)$/i;

export function isImageFile(file) {
  if (!file) return false;
  if (file.type && SUPPORTED_IMAGE_TYPES.has(file.type.toLowerCase())) return true;
  if (typeof file.name === "string" && IMAGE_EXT_REGEX.test(file.name)) return true;
  return false;
}

export function validateImageFile(file) {
  if (!file) return "No image selected.";
  if (!isImageFile(file)) {
    return `"${file.name || "File"}" is not a supported image (PNG, JPG, WebP, or GIF).`;
  }
  if (typeof file.size === "number" && file.size > MAX_RAW_IMAGE_BYTES) {
    return `"${file.name || "Image"}" is too large (max 15 MB).`;
  }
  return null;
}

export function extractImagesFromClipboard(clipboardData) {
  if (!clipboardData) return [];
  const files = [];
  const seen = new Set();

  if (clipboardData.items) {
    for (const item of Array.from(clipboardData.items)) {
      if (item?.kind === "file" && item.type?.startsWith("image/")) {
        const f = item.getAsFile?.();
        if (f && isImageFile(f)) {
          const sig = `${f.name || ""}:${f.size}:${f.type}`;
          if (!seen.has(sig)) {
            seen.add(sig);
            files.push(f);
          }
        }
      }
    }
  }

  if (clipboardData.files) {
    for (const f of Array.from(clipboardData.files)) {
      if (isImageFile(f)) {
        const sig = `${f.name || ""}:${f.size}:${f.type}`;
        if (!seen.has(sig)) {
          seen.add(sig);
          files.push(f);
        }
      }
    }
  }

  return files;
}

export function extractFilesFromDrop(dataTransfer) {
  const images = [];
  const pdfs = [];
  if (!dataTransfer) return { images, pdfs };

  const rawFiles = dataTransfer.files ? Array.from(dataTransfer.files) : [];
  for (const file of rawFiles) {
    if (file.type === "application/pdf" || /\.pdf$/i.test(file.name || "")) {
      pdfs.push(file);
    } else if (isImageFile(file)) {
      images.push(file);
    }
  }

  return { images, pdfs };
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(`Failed to read "${file.name || "image"}".`));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    if (typeof Image === "undefined") {
      return reject(new Error("Image constructor unavailable"));
    }
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode image."));
    img.src = src;
  });
}

function renderResizedDataUrl(img, maxDim, mimeType, quality) {
  const origW = img.naturalWidth || img.width || 0;
  const origH = img.naturalHeight || img.height || 0;
  if (!origW || !origH || typeof document === "undefined") {
    return null;
  }

  const scale = Math.min(1, maxDim / Math.max(origW, origH));
  const width = Math.max(1, Math.round(origW * scale));
  const height = Math.max(1, Math.round(origH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.drawImage(img, 0, 0, width, height);
  const dataUrl = canvas.toDataURL(mimeType, quality);
  return { dataUrl, width, height };
}

export async function processImageFile(
  file,
  { maxDim = 1280, thumbMaxDim = 180, quality = 0.85 } = {}
) {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const id = `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const name = file.name || `pasted-image-${new Date().toISOString().slice(11, 19).replace(/:/g, "")}.png`;
  const origMime = (file.type || "image/png").toLowerCase();

  try {
    const img = await loadImageElement(rawDataUrl);
    // Preserve PNG for crisp UI screenshots unless very large; compress photos as JPEG
    const preferPng = origMime === "image/png" && rawDataUrl.length <= 1_400_000;
    const outMime = preferPng ? "image/png" : "image/jpeg";

    const full = renderResizedDataUrl(img, maxDim, outMime, quality);
    const thumb = renderResizedDataUrl(img, thumbMaxDim, "image/jpeg", 0.72);

    if (full?.dataUrl) {
      return {
        id,
        name,
        mimeType: outMime,
        width: full.width,
        height: full.height,
        dataUrl: full.dataUrl,
        thumbDataUrl: thumb?.dataUrl || full.dataUrl,
      };
    }
  } catch {
    // Fallback to raw DataURL if canvas/Image decoding is unavailable (e.g. headless DOM tests)
  }

  return {
    id,
    name,
    mimeType: origMime === "image/jpg" ? "image/jpeg" : origMime,
    width: 0,
    height: 0,
    dataUrl: rawDataUrl,
    thumbDataUrl: rawDataUrl,
  };
}

export async function processImageFiles(files = [], existingCount = 0, options = {}) {
  const remaining = Math.max(0, MAX_CHAT_IMAGES - existingCount);
  const added = [];
  const skippedReasons = [];

  const list = Array.from(files || []);
  if (list.length > remaining) {
    skippedReasons.push(`Maximum ${MAX_CHAT_IMAGES} images per message.`);
  }

  for (const file of list.slice(0, remaining)) {
    try {
      const processed = await processImageFile(file, options);
      added.push(processed);
    } catch (err) {
      skippedReasons.push(err.message);
    }
  }

  return { added, skippedReasons };
}

/**
 * Strip full-resolution dataUrl payloads before saving threads to localStorage or DB,
 * retaining compact thumbnails for UI display.
 */
export function stripHeavyImagePayloads(attachments = []) {
  if (!Array.isArray(attachments)) return [];
  return attachments.map((att) => ({
    id: att.id,
    name: att.name,
    mimeType: att.mimeType,
    width: att.width,
    height: att.height,
    thumbDataUrl: att.thumbDataUrl || undefined,
  }));
}
