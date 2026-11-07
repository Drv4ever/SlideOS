import { describe, it, expect } from "vitest";

describe("Agent Action Dispatch Logic", () => {
  it("should mutate slides with change_layout action", () => {
    const initialSlides = [
      { id: "s1", heading: "Slide 1", layout: "content-only", content: ["A", "B"] },
      { id: "s2", heading: "Slide 2", layout: "bullets-image", content: ["C", "D"] },
    ];

    const actions = [
      { type: "change_layout", params: { slideIndex: 1, layout: "timeline" } },
    ];

    let nextSlides = [...initialSlides];
    actions.forEach((act) => {
      if (act.type === "change_layout") {
        nextSlides[act.params.slideIndex] = {
          ...nextSlides[act.params.slideIndex],
          layout: act.params.layout,
        };
      }
    });

    expect(nextSlides[1].layout).toBe("timeline");
    expect(nextSlides[0].layout).toBe("content-only");
  });

  it("should update slide heading and content with update_slide action", () => {
    const initialSlides = [
      { id: "s1", heading: "Passive Title", content: ["Point 1", "Point 2"] },
    ];

    const actions = [
      {
        type: "update_slide",
        params: {
          slideIndex: 0,
          heading: "Active Outcome Title: Driving 10x ROI",
          content: ["Point 1 shortened", "Point 2 sharpened"],
        },
      },
    ];

    let nextSlides = [...initialSlides];
    actions.forEach((act) => {
      if (act.type === "update_slide") {
        nextSlides[act.params.slideIndex] = {
          ...nextSlides[act.params.slideIndex],
          heading: act.params.heading,
          content: act.params.content,
        };
      }
    });

    expect(nextSlides[0].heading).toBe("Active Outcome Title: Driving 10x ROI");
    expect(nextSlides[0].content).toHaveLength(2);
  });

  it("should insert a new slide at the requested index", () => {
    const initialSlides = [
      { id: "s1", heading: "Intro" },
      { id: "s2", heading: "Closing" },
    ];

    const actions = [
      {
        type: "insert_slide",
        params: {
          index: 1,
          heading: "Market Validation",
          content: ["Stat 1", "Stat 2"],
          layout: "stat-grid",
        },
      },
    ];

    let nextSlides = [...initialSlides];
    actions.forEach((act) => {
      if (act.type === "insert_slide") {
        const newSlide = {
          id: "s-inserted",
          heading: act.params.heading,
          content: act.params.content,
          layout: act.params.layout,
        };
        nextSlides.splice(act.params.index, 0, newSlide);
      }
    });

    expect(nextSlides).toHaveLength(3);
    expect(nextSlides[1].heading).toBe("Market Validation");
    expect(nextSlides[1].layout).toBe("stat-grid");
  });
});
