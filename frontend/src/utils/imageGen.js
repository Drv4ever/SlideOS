// Keyless AI image generation via Pollinations. The URL itself is the image —
// no API key or upload step. A paid provider (Stability/OpenAI) can replace
// generateSlideImage later without touching any UI code.

const POLLINATIONS_BASE = "https://image.pollinations.ai/prompt";

// Build a Pollinations image URL for a 16:9 slide canvas (1100x618 web,
// 10x5.625in PPTX), matching the aspect ratio every renderer uses.
export function buildPollinationsUrl(
  prompt,
  { width = 1536, height = 864, seed, model = "flux" } = {}
) {
  const params = new URLSearchParams({
    width: String(width),
    height: String(height),
    nologo: "true",
    model,
  });
  if (seed !== undefined && seed !== null) {
    params.set("seed", String(seed));
  }
  return `${POLLINATIONS_BASE}/${encodeURIComponent(prompt)}?${params.toString()}`;
}

// Return a usable image URL for the given prompt. Probes the endpoint when
// `probe !== false` and throws on explicit HTTP payment/auth failures (e.g. 402)
// so callers can fall back to stock photography instead of embedding broken URLs.
export async function generateSlideImage(prompt, opts) {
  const url = buildPollinationsUrl(prompt, opts);
  if (opts?.probe === false) return url;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url, { method: "HEAD", signal: controller.signal });
    if (res.ok) return url;
    if (res.status === 401 || res.status === 402 || res.status === 403 || res.status === 429 || res.status >= 500) {
      throw new Error(`AI image service returned HTTP ${res.status}`);
    }
  } catch (err) {
    if (err?.message?.startsWith("AI image service returned HTTP")) {
      throw err;
    }
    // Network/CORS timeout on HEAD: return URL so <img> gets a chance to load it.
    console.warn("Pollinations probe skipped, returning URL:", err.message);
  } finally {
    clearTimeout(timer);
  }
  return url;
}