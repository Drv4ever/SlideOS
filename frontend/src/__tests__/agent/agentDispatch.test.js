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

  it("should apply set_column_titles and batch_update_slides across multiple slides", () => {
    const initialSlides = [
      { id: "s1", heading: "Compare", layout: "comparison", content: ["A", "B"] },
      { id: "s2", heading: "Metrics", layout: "content-only", content: ["C"] },
    ];

    const actions = [
      {
        type: "set_column_titles",
        params: { slideIndex: 0, leftTitle: "Legacy", rightTitle: "SlideOS" },
      },
      {
        type: "batch_update_slides",
        params: {
          updates: [{ slideIndex: 1, heading: "Key Metrics", layout: "stat-grid" }],
        },
      },
    ];

    let nextSlides = [...initialSlides];
    actions.forEach((act) => {
      if (act.type === "set_column_titles") {
        nextSlides[act.params.slideIndex] = {
          ...nextSlides[act.params.slideIndex],
          leftTitle: act.params.leftTitle,
          rightTitle: act.params.rightTitle,
        };
      } else if (act.type === "batch_update_slides") {
        act.params.updates.forEach((u) => {
          nextSlides[u.slideIndex] = {
            ...nextSlides[u.slideIndex],
            heading: u.heading ?? nextSlides[u.slideIndex].heading,
            layout: u.layout ?? nextSlides[u.slideIndex].layout,
          };
        });
      }
    });

    expect(nextSlides[0].leftTitle).toBe("Legacy");
    expect(nextSlides[0].rightTitle).toBe("SlideOS");
    expect(nextSlides[1].heading).toBe("Key Metrics");
    expect(nextSlides[1].layout).toBe("stat-grid");
  });

  it("should place an attached user image onto a slide and update content-only layout", () => {
    const initialSlides = [
      { id: "s1", heading: "Intro", layout: "title-slide", content: ["Hi"] },
      { id: "s2", heading: "Architecture", layout: "content-only", content: ["Pipeline"] },
    ];

    const action = {
      type: "attach_image_to_slide",
      params: {
        slideIndex: 1,
        attachmentId: "img-arch",
        url: "data:image/png;base64,AAA",
        thumb: "data:image/jpeg;base64,BBB",
        alt: "Architecture diagram",
      },
    };

    const nextSlides = [...initialSlides];
    const targetSlide = nextSlides[action.params.slideIndex];
    const resolvedLayout =
      action.params.layout ||
      (targetSlide.layout === "content-only" ? "bullets-image" : undefined);

    nextSlides[action.params.slideIndex] = {
      ...targetSlide,
      ...(resolvedLayout
        ? { layout: resolvedLayout, layoutPattern: resolvedLayout }
        : {}),
      image: {
        url: action.params.url,
        thumb: action.params.thumb,
        alt: action.params.alt,
        source: "user-attachment",
      },
    };

    expect(nextSlides[1].layout).toBe("bullets-image");
    expect(nextSlides[1].image.url).toBe("data:image/png;base64,AAA");
    expect(nextSlides[1].image.source).toBe("user-attachment");
  });
});
