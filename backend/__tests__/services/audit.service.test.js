import { auditDeckStructure } from "../../src/services/agent/audit.service.js";

describe("audit.service unit tests", () => {
  it("should handle empty deck gracefully", () => {
    const res = auditDeckStructure({});
    expect(res.score).toBe(50);
    expect(res.feedback).toHaveLength(1);
  });

  it("should audit a presentation with varied layouts and return score & personas", () => {
    const deck = {
      slides: [
        { heading: "Welcome to SlideOS", layout: "title-slide", content: ["Revolutionizing presentations"] },
        { heading: "Market Opportunity", layout: "big-stat", content: ["$120B TAM"] },
        { heading: "Product Roadmap", layout: "timeline", content: ["Q1: Launch", "Q2: Scale"] },
        { heading: "Conclusion & Ask", layout: "closing", content: ["Join our journey"] },
      ],
    };

    const audit = auditDeckStructure(deck);
    expect(audit.score).toBeGreaterThanOrEqual(70);
    expect(audit.visualScore).toBeGreaterThanOrEqual(60);
    expect(audit.personas.investor).toBeDefined();
    expect(audit.personas.executive).toBeDefined();
  });

  it("should flag visual monotony when multiple slides share the same layout", () => {
    const deck = {
      slides: [
        { heading: "Slide 1", layout: "content-only", content: ["A", "B"] },
        { heading: "Slide 2", layout: "content-only", content: ["C", "D"] },
        { heading: "Slide 3", layout: "content-only", content: ["E", "F"] },
        { heading: "Slide 4", layout: "content-only", content: ["G", "H"] },
        { heading: "Slide 5", layout: "content-only", content: ["I", "J"] },
      ],
    };

    const audit = auditDeckStructure(deck);
    expect(audit.feedback.some((f) => f.includes("Visual Monotony"))).toBe(true);
    expect(audit.recommendedFixes.some((fix) => fix.id === "diversify_layouts")).toBe(true);
  });
});
