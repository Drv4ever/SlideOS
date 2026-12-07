import { fakeAIGenerate } from "../utils/fakeaigeneration.js";
import { validateGenerateInput } from "../validaters/generate.validator.js";
import { generateWithGroq } from "../services/groq.service.js";
import { fetchSlideImages } from "../services/image.service.js";

export const generatePresentation = async (req, res) => {
  try {
    const data = req.body;

    const error = validateGenerateInput(data);
    if (error) {
      return res.status(400).json({ success: false, error });
    }

    let presentation;

    try {
      presentation = await generateWithGroq({
        ...data,
        mode: data.mode || "generate",
        customModelConfig: data.customModelConfig || null,
      });
    } catch (aiError) {
      console.error("Groq API error:", aiError.message);
      const errMsg = aiError.message || "";
      const isJsonFailure =
        errMsg.includes("json_validate_failed") ||
        errMsg.includes("Failed to validate JSON") ||
        errMsg.includes("was not valid JSON");
      const isHardProviderFailure =
        !isJsonFailure &&
        (["CLI_NOT_INSTALLED", "CLI_AUTH_REQUIRED", "BRIDGE_REQUIRED", "CLI_EXEC_FAILED"].includes(
          aiError.code
        ) ||
          errMsg.includes("GROQ_API_KEY") ||
          errMsg.includes("API key is required") ||
          errMsg.includes("401") ||
          errMsg.includes("403") ||
          errMsg.includes("404") ||
          errMsg.includes("billing") ||
          errMsg.includes("Unauthorized") ||
          errMsg.includes("invalid_api_key") ||
          errMsg.includes("model_not_found") ||
          errMsg.includes("insufficient_quota"));

      if (isHardProviderFailure) {
        throw new Error(`Groq API failed: ${errMsg}`);
      }
      console.warn("Groq failed, using fallback generation");
      presentation = fakeAIGenerate(data);
    }

    const images = data.pdfContext
      ? await fetchSlideImages(presentation.slides, {
          pdfFigures: data.pdfContext?.figures || [],
          imageStrategy: data.imageStrategy || "mimic",
          theme: data.theme,
        })
      : await fetchSlideImages(presentation.slides);

    const attachedById = new Map(
      (Array.isArray(data.images) ? data.images : [])
        .filter((img) => img?.id && typeof img.dataUrl === "string")
        .map((img) => [img.id, img])
    );

    presentation.slides = presentation.slides.map((slide, i) => {
      const matchedAtt = slide?.sourceAttachmentId ? attachedById.get(slide.sourceAttachmentId) : null;
      if (matchedAtt) {
        return {
          ...slide,
          image: {
            url: matchedAtt.dataUrl,
            thumb: matchedAtt.thumbDataUrl || matchedAtt.dataUrl,
            alt: slide.heading || matchedAtt.name || "Attached slide image",
            source: "user-attachment",
          },
        };
      }
      return {
        ...slide,
        ...(images[i]?.mimicPrompt ? { mimicPrompt: images[i].mimicPrompt } : {}),
        image: images[i],
      };
    });

    return res.status(200).json({
      success: true,
      data: presentation,
    });
  } catch (error) {
    console.error("GENERATION ERROR:", error);
    return res.status(500).json({
      success: false,
      error: "An unexpected error occurred.",
      details: error.message,
    });
  }
};

/**
 * Resolve Unsplash / Pollinations imagery for slides synthesized client-side via slideos-bridge.
 */
export const resolvePresentationImages = async (req, res) => {
  try {
    const { slides = [], pdfContext = null, imageStrategy = "mimic", theme = null } = req.body || {};

    if (!Array.isArray(slides)) {
      return res.status(400).json({ success: false, error: "slides must be an array." });
    }

    const images = pdfContext
      ? await fetchSlideImages(slides, {
          pdfFigures: pdfContext?.figures || [],
          imageStrategy,
          theme,
        })
      : await fetchSlideImages(slides);

    const enrichedSlides = slides.map((slide, i) => ({
      ...slide,
      ...(images[i]?.mimicPrompt ? { mimicPrompt: images[i].mimicPrompt } : {}),
      image: images[i],
    }));

    return res.status(200).json({
      success: true,
      data: { slides: enrichedSlides },
    });
  } catch (error) {
    console.error("IMAGE RESOLUTION ERROR:", error);
    return res.status(500).json({
      success: false,
      error: "Failed to resolve slide images.",
      details: error.message,
    });
  }
};
