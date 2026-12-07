const VALID_IMAGE_STRATEGIES = ["mimic", "original", "stock"];

function hasPdfContent(pdfContext) {
  if (!pdfContext || typeof pdfContext !== "object") return false;
  if (typeof pdfContext.documentText === "string" && pdfContext.documentText.trim().length > 0) {
    return true;
  }
  if (Array.isArray(pdfContext.pages)) {
    return pdfContext.pages.some(
      (p) => typeof p?.text === "string" && p.text.trim().length > 0
    );
  }
  return false;
}

function hasImageAttachments(images) {
  return (
    Array.isArray(images) &&
    images.some((img) => img && typeof img.dataUrl === "string" && img.dataUrl.startsWith("data:image/"))
  );
}

export const validateGenerateInput = (data) => {
   if (!data) {
     return "Request body is missing";
   }
 
   const {
     prompt,
     slides,
     textAmount,
     theme,
     pdfContext,
     imageStrategy,
     images,
   } = data;
 
   // Prompt validation (optional when valid PDF context or images are supplied)
   if ((!prompt || prompt.trim() === "") && !hasPdfContent(pdfContext) && !hasImageAttachments(images)) {
     return "Prompt is required";
   }

   if (imageStrategy !== undefined && !VALID_IMAGE_STRATEGIES.includes(imageStrategy)) {
     return "Invalid image strategy";
   }
 
   // Slides validation
   if (!slides || slides < 1 || slides > 20) {
     return "Slides must be between 1 and 20";
   }
 
   // Text amount validation
   if (!["minimal", "concise", "detailed", "extensive"].includes(textAmount)) {
     return "Invalid text amount";
   }
 
   // Theme validation
   if (!theme) {
     return "Theme is required";
   }
 
   return null; // means VALID
 };
 