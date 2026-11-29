import request from "supertest";
import app from "../../app.js";
import agentRoutes from "../../src/routes/agent.route.js";

app.use("/api/agent", agentRoutes);

describe("Agent Controller Integration", () => {
  describe("POST /api/agent/chat", () => {
    it("should return 400 if messages array is missing", async () => {
      const res = await request(app)
        .post("/api/agent/chat")
        .send({ deck: { slides: [] } });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it("should successfully return agent actions for a valid chat message", async () => {
      const res = await request(app)
        .post("/api/agent/chat")
        .send({
          messages: [{ role: "user", content: "Switch this to a timeline layout" }],
          deck: {
            slides: [
              { heading: "Phase Plan", layout: "content-only", content: ["Step 1", "Step 2"] },
            ],
          },
          activeIndex: 0,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.reply).toBeDefined();
      expect(Array.isArray(res.body.data.actions)).toBe(true);
    });
  });

  describe("POST /api/agent/audit", () => {
    it("should return audit scorecard for presentation", async () => {
      const res = await request(app)
        .post("/api/agent/audit")
        .send({
          deck: {
            slides: [
              { heading: "Intro", layout: "title-slide", content: ["Subtitle"] },
              { heading: "Closing", layout: "closing", content: ["Thanks"] },
            ],
          },
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.score).toBeDefined();
      expect(res.body.data.personas).toBeDefined();
    });
  });

  describe("POST /api/agent/chat/stream", () => {
    it("should stream SSE chunk and done events for a valid request", async () => {
      const res = await request(app)
        .post("/api/agent/chat/stream")
        .send({
          messages: [{ role: "user", content: "Switch this to a timeline layout" }],
          deck: {
            slides: [
              { heading: "Phase Plan", layout: "content-only", content: ["Step 1", "Step 2"] },
            ],
          },
          activeIndex: 0,
        });

      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toContain("text/event-stream");
      expect(res.text).toContain("event: chunk");
      expect(res.text).toContain("event: done");
    });
  });
});
