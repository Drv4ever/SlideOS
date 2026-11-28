import {
  resolveVisionConfig,
  parseVisionJson,
  ocrScannedPages,
  analyzePdfFigures,
  analyzePdfContent,
} from "../../src/services/pdfVision.service.js";

global.fetch = jest.fn();

describe("pdfVision.service", () => {
  const originalKey = process.env.GROQ_API_KEY;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.GROQ_API_KEY = "test-groq-key";
  });

  afterAll(() => {
    process.env.GROQ_API_KEY = originalKey;
  });

  test("resolveVisionConfig selects Groq llama-4-scout when using Groq host", () => {
    const cfg = resolveVisionConfig();
    expect(cfg).toEqual({
      apiKey: "test-groq-key",
      baseUrl: "https://api.groq.com/openai/v1",
      model: "meta-llama/llama-4-scout-17b-16e-instruct",
    });
  });

  test("resolveVisionConfig returns null when no API key and not local", () => {
    delete process.env.GROQ_API_KEY;
    expect(resolveVisionConfig()).toBeNull();
  });

  test("parseVisionJson strips markdown fences and recovers embedded JSON", () => {
    expect(parseVisionJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseVisionJson('Here is the result: {"pages":[]} end.')).toEqual({ pages: [] });
    expect(parseVisionJson("not json", { fallback: true })).toEqual({ fallback: true });
  });

  test("ocrScannedPages batches >5 pages into multiple Vision calls", async () => {
    const scannedPages = Array.from({ length: 6 }, (_, i) => ({
      pageNumber: i + 1,
      imageDataUrl: `data:image/jpeg;base64,AAA${i}`,
    }));

    global.fetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  pages: [1, 2, 3, 4, 5].map((n) => ({
                    pageNumber: n,
                    text: `OCR text page ${n}`,
                    detectedHeadings: [`Heading ${n}`],
                  })),
                }),
              },
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  pages: [{ pageNumber: 6, text: "OCR text page 6", detectedHeadings: [] }],
                }),
              },
            },
          ],
        }),
      });

    const config = resolveVisionConfig();
    const res = await ocrScannedPages({ scannedPages, config });

    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(res).toHaveLength(6);
    expect(res[0]).toEqual({
      pageNumber: 1,
      text: "OCR text page 1",
      detectedHeadings: ["Heading 1"],
    });
    expect(res[5].text).toBe("OCR text page 6");
  });

  test("analyzePdfFigures returns structured mimicPrompt and extractedData", async () => {
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                figures: [
                  {
                    figureId: "FIG-1",
                    kind: "chart",
                    shouldInclude: true,
                    caption: "Quarterly revenue growth bar chart",
                    extractedData: ["Q1: $1.2M", "Q4: $3.8M"],
                    mimicPrompt: "Clean isometric corporate bar chart illustration showing upward revenue trajectory in navy and warm coral tones",
                  },
                ],
              }),
            },
          },
        ],
      }),
    });

    const config = resolveVisionConfig();
    const res = await analyzePdfFigures({
      figures: [{ figureId: "FIG-1", pageNumber: 2, dataUrl: "data:image/jpeg;base64,ABC" }],
      pageTextsByNumber: { 2: "Revenue surged in Q4" },
      config,
    });

    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({
      figureId: "FIG-1",
      kind: "chart",
      shouldInclude: true,
      extractedData: ["Q1: $1.2M", "Q4: $3.8M"],
    });
    expect(res[0].mimicPrompt).toContain("bar chart");
  });

  test("analyzePdfContent reports visionAvailable=false when API key is missing", async () => {
    delete process.env.GROQ_API_KEY;
    const res = await analyzePdfContent({
      scannedPages: [{ pageNumber: 1, imageDataUrl: "data:image/jpeg;base64,ABC" }],
      figures: [{ figureId: "FIG-1", pageNumber: 1, dataUrl: "data:image/jpeg;base64,DEF" }],
    });

    expect(res.visionAvailable).toBe(false);
    expect(res.ocrPages).toEqual([]);
    expect(res.figures).toHaveLength(1);
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
