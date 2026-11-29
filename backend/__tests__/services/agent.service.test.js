import {
  buildDeckContext,
  parseAgentResponse,
  fallbackAgentHandler,
  executeAgentTool,
  runAgentChat,
} from "../../src/services/agent/agent.service.js";

describe("agent.service unit tests", () => {
  describe("buildDeckContext", () => {
    it("should format presentation context with active slide and slides graph", () => {
      const slides = [
        { heading: "Welcome", layout: "title-slide", content: ["Subheading"] },
        { heading: "Market Opportunity", layout: "bullets-image", content: ["TAM is $50B", "Fast growth"] },
      ];
      const context = buildDeckContext({
        slides,
        activeIndex: 1,
        theme: { primary: "#f97316" },
        title: "Startup Pitch",
      });

      expect(context).toContain('Deck Title: "Startup Pitch"');
      expect(context).toContain("Total Slides: 2");
      expect(context).toContain("Currently Active Slide: Slide 2 (index: 1)");
      expect(context).toContain('[Slide 1] (index: 0, layout: "title-slide")');
      expect(context).toContain('[Slide 2] (index: 1, layout: "bullets-image")');
      expect(context).toContain("TAM is $50B");
    });
  });

  describe("parseAgentResponse", () => {
    it("should parse valid JSON object with actions", () => {
      const json = JSON.stringify({
        thought: "Converting to timeline",
        reply: "Switched to timeline layout",
        actions: [{ type: "change_layout", params: { slideIndex: 0, layout: "timeline" } }],
      });
      const parsed = parseAgentResponse(json);
      expect(parsed.thought).toBe("Converting to timeline");
      expect(parsed.reply).toBe("Switched to timeline layout");
      expect(parsed.actions).toHaveLength(1);
      expect(parsed.actions[0].type).toBe("change_layout");
    });

    it("should parse JSON wrapped in markdown code fences", () => {
      const fenced = "```json\n" + JSON.stringify({
        thought: "Shortening text",
        reply: "Made slide punchier",
        actions: [{ type: "update_slide", params: { slideIndex: 1, heading: "Punchy Heading" } }],
      }) + "\n```";
      const parsed = parseAgentResponse(fenced);
      expect(parsed.thought).toBe("Shortening text");
      expect(parsed.actions).toHaveLength(1);
    });

    it("should handle non-JSON text gracefully without throwing", () => {
      const parsed = parseAgentResponse("I have analyzed your presentation and recommend adding a timeline.");
      expect(parsed.reply).toContain("analyzed your presentation");
      expect(parsed.actions).toEqual([]);
    });
  });

  describe("fallbackAgentHandler", () => {
    const mockSlides = [
      { heading: "Intro", layout: "title-slide", content: ["First bullet"] },
      { heading: "Detailed Plan", layout: "content-only", content: ["Step 1 is very long and has lots of words. Need to shorten it."] },
    ];

    it("should detect layout switch request", () => {
      const res = fallbackAgentHandler({
        prompt: "Can you change this to a timeline layout?",
        activeIndex: 1,
        slides: mockSlides,
      });
      expect(res.actions).toHaveLength(1);
      expect(res.actions[0].type).toBe("change_layout");
      expect(res.actions[0].params.layout).toBe("timeline");
    });

    it("should detect make punchy request", () => {
      const res = fallbackAgentHandler({
        prompt: "make it punchy",
        activeIndex: 1,
        slides: mockSlides,
      });
      expect(res.actions).toHaveLength(1);
      expect(res.actions[0].type).toBe("update_slide");
      expect(res.reply).toContain("condensed");
    });

    it("should detect speaker notes request", () => {
      const res = fallbackAgentHandler({
        prompt: "write speaker notes for this slide",
        activeIndex: 1,
        slides: mockSlides,
      });
      expect(res.actions).toHaveLength(1);
      expect(res.actions[0].type).toBe("generate_speaker_notes");
      expect(res.actions[0].params.notes).toBeDefined();
    });
  });

  describe("executeAgentTool", () => {
    it("should run audit_deck without emitting a frontend mutation", () => {
      const workingDeck = {
        title: "Pitch",
        slides: [
          { heading: "Intro", layout: "title-slide", content: ["Sub"] },
          { heading: "Metrics", layout: "content-only", content: ["1", "2", "3", "4", "5", "6"] },
        ],
      };
      const result = executeAgentTool({
        action: { type: "audit_deck", params: {} },
        workingDeck,
      });
      expect(result.mutation).toBeNull();
      expect(result.observation).toContain("Audit Result -> Score:");
    });

    it("should ignore unsupported action types safely", () => {
      const workingDeck = { slides: [{ heading: "A", layout: "content-only", content: [] }] };
      const result = executeAgentTool({
        action: { type: "change_theme_colors", params: { primary: "#000" } },
        workingDeck,
      });
      expect(result.mutation).toBeNull();
      expect(result.observation).toContain("Unsupported action");
    });

    it("should mutate workingDeck and return valid mutation for change_layout", () => {
      const workingDeck = {
        slides: [{ heading: "Roadmap", layout: "content-only", content: ["Q1", "Q2"] }],
      };
      const result = executeAgentTool({
        action: { type: "change_layout", params: { slideIndex: 0, layout: "timeline" } },
        workingDeck,
      });
      expect(workingDeck.slides[0].layout).toBe("timeline");
      expect(result.mutation).toEqual({
        type: "change_layout",
        params: { slideIndex: 0, layout: "timeline" },
      });
    });
  });

  describe("runAgentChat multi-step ReAct loop", () => {
    it("should execute analysis tools internally and continue until status is done", async () => {
      const originalFetch = global.fetch;
      let callCount = 0;

      global.fetch = async () => {
        callCount += 1;
        if (callCount === 1) {
          return {
            ok: true,
            json: async () => ({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      status: "continue",
                      thought: "Auditing deck first",
                      reply: "Auditing...",
                      actions: [{ type: "audit_deck", params: {} }],
                    }),
                  },
                },
              ],
            }),
          };
        }
        return {
          ok: true,
          json: async () => ({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    status: "done",
                    thought: "Converted slide 2 to stat-grid based on audit",
                    reply: "I audited your deck and upgraded Slide 2 to a **stat-grid** layout.",
                    actions: [
                      { type: "change_layout", params: { slideIndex: 1, layout: "stat-grid" } },
                    ],
                  }),
                },
              },
            ],
          }),
        };
      };

      try {
        const result = await runAgentChat({
          messages: [{ role: "user", content: "Audit my deck and fix layout diversity" }],
          deck: {
            title: "Demo",
            slides: [
              { heading: "Intro", layout: "title-slide", content: ["Welcome"] },
              { heading: "Traction", layout: "content-only", content: ["10x", "99%"] },
            ],
          },
          activeIndex: 1,
          customModelConfig: {
            apiKey: "test-key",
            baseUrl: "https://api.groq.com/openai/v1",
            model: "openai/gpt-oss-120b",
          },
        });

        expect(callCount).toBe(2);
        expect(result.reply).toContain("stat-grid");
        // Only the valid mutation should be returned, never audit_deck
        expect(result.actions).toEqual([
          { type: "change_layout", params: { slideIndex: 1, layout: "stat-grid" } },
        ]);
      } finally {
        global.fetch = originalFetch;
      }
    });
  });
});
