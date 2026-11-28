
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
      presentation = await generateWithGroq({ ...data, mode: data.mode || "generate" });
    } catch (aiError) {
      console.error("Groq API error:", aiError.message);
      const errMsg = aiError.message;
      // The LLM returned unparseable JSON — a generation-quality problem, not an
      // API access problem. Fall back so the user still gets a deck.
      const isJsonFailure =
        errMsg.includes("json_validate_failed") ||
        errMsg.includes("Failed to validate JSON") ||
        errMsg.includes("was not valid JSON");
      if (!isJsonFailure && (
        errMsg.includes("GROQ_API_KEY") ||
        errMsg.includes("401") ||
        errMsg.includes("403") ||
        errMsg.includes("404") ||
        errMsg.includes("400") ||
        errMsg.includes("billing") ||
        errMsg.includes("Unauthorized") ||
        errMsg.includes("invalid_api_key") ||
        errMsg.includes("model_not_found") ||
        errMsg.includes("rate limit") ||
        errMsg.includes("Rate limit") ||
        errMsg.includes("insufficient_quota")
      )) {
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

    presentation.slides = presentation.slides.map((slide, i) => ({
      ...slide,
      ...(images[i]?.mimicPrompt ? { mimicPrompt: images[i].mimicPrompt } : {}),
      image: images[i],
    }));

    return res.status(200).json({
      success: true,
      data: presentation,
    });

  } catch (error) {
    console.error("GENERATION ERROR:", error);
    return res.status(500).json({ success: false, error: "An unexpected error occurred.", details: error.message });
  }
};

// the basic flow
// Button Click
//  ↓
// POST /api/generate
//  ↓
// Controller
//  ↓
// Fake AI Logic (rules)
//  ↓
// Structured JSON
//  ↓
// Frontend renders
