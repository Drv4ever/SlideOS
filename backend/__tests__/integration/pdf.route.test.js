import request from "supertest";
import app from "../../app.js";
import pdfRoutes from "../../src/routes/pdf.route.js";

app.use("/api/pdf", pdfRoutes);

global.fetch = jest.fn();

describe("POST /api/pdf/analyze", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.GROQ_API_KEY = "test-groq-key";
  });

  test("returns 200 with empty arrays when no scannedPages or figures are sent", async () => {
    const res = await request(app)
      .post("/api/pdf/analyze")
      .send({ scannedPages: [], figures: [] });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      data: { visionAvailable: true, ocrPages: [], figures: [] },
    });
  });

  test("returns 400 when scannedPage imageDataUrl is invalid", async () => {
    const res = await request(app)
      .post("/api/pdf/analyze")
      .send({
        scannedPages: [{ pageNumber: 1, imageDataUrl: "http://evil.local/img.png" }],
        figures: [],
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test("returns 400 when scannedPages exceeds limit", async () => {
    const scannedPages = Array.from({ length: 21 }, (_, i) => ({
      pageNumber: i + 1,
      imageDataUrl: "data:image/jpeg;base64,AAAA",
    }));
    const res = await request(app)
      .post("/api/pdf/analyze")
      .send({ scannedPages, figures: [] });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain("Too many scanned pages");
  });

  test("analyzes scannedPages and figures via Vision service", async () => {
    global.fetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  pages: [{ pageNumber: 1, text: "Scanned heading\nBullet 1", detectedHeadings: ["Scanned heading"] }],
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
                  figures: [
                    {
                      figureId: "FIG-1",
                      kind: "diagram",
                      shouldInclude: true,
                      caption: "System architecture diagram",
                      extractedData: ["API Gateway", "Worker Pool"],
                      mimicPrompt: "Minimal isometric cloud architecture diagram on dark slate background",
                    },
                  ],
                }),
              },
            },
          ],
        }),
      });

    const res = await request(app)
      .post("/api/pdf/analyze")
      .send({
        scannedPages: [{ pageNumber: 1, imageDataUrl: "data:image/jpeg;base64,AAAA" }],
        figures: [{ figureId: "FIG-1", pageNumber: 2, dataUrl: "data:image/png;base64,BBBB" }],
        pageTextsByNumber: { 2: "System diagram" },
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.ocrPages[0].text).toBe("Scanned heading\nBullet 1");
    expect(res.body.data.figures[0].mimicPrompt).toContain("architecture diagram");
  });
});
