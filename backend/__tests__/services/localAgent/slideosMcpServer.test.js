import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createSlideosMcpServer } from "../../../src/mcp/slideosMcpServer.js";
import { callSessionIpc } from "../../../src/mcp/slideosMcpServer.js";
import { SessionHub } from "../../../src/services/local-agent/sessionRegistry.js";

describe("slideosMcpServer & SessionHub IPC", () => {
  let hub;

  beforeEach(() => {
    hub = new SessionHub();
  });

  afterEach(async () => {
    await hub.close();
  });

  test("reads deck, audits, enforces revision checks, emits live slide-ops, and resolves attach_image over MCP", async () => {
    const emittedOps = [];
    const handle = await hub.createSession({
      deck: {
        title: "Series A Deck",
        theme: { id: "cornflower", colors: { primary: "#3b82f6" } },
        slides: [
          { id: "s1", heading: "Overview", layout: "title-slide", content: ["Seed to Series A"] },
          { id: "s2", heading: "Traction", layout: "content-only", content: ["1", "2", "3", "4", "5", "6"] },
        ],
      },
      activeIndex: 1,
      attachments: [
        {
          id: "att-1",
          name: "chart.png",
          mimeType: "image/png",
          dataUrl: "data:image/png;base64,AAAA",
          thumbDataUrl: "data:image/jpeg;base64,BBBB",
        },
      ],
      onSlideOps: (ops) => emittedOps.push(...ops),
    });

    const server = createSlideosMcpServer((tool, params) =>
      callSessionIpc(tool, params, { url: handle.url, token: handle.token })
    );
    const client = new Client({ name: "test-client", version: "1.0.0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    try {
      const { tools } = await client.listTools();
      expect(tools.map((t) => t.name)).toEqual(
        expect.arrayContaining([
          "slideos_read_deck",
          "slideos_inspect_slide",
          "slideos_audit_deck",
          "slideos_apply_edits",
          "slideos_set_speaker_notes",
          "slideos_update_theme",
          "slideos_refresh_image",
          "slideos_attach_image",
        ])
      );

      const readRes = await client.callTool({ name: "slideos_read_deck", arguments: {} });
      const readData = JSON.parse(readRes.content[0].text);
      expect(readData.revision).toBe(1);
      expect(readData.attachments).toEqual([{ id: "att-1", name: "chart.png", mimeType: "image/png" }]);

      const auditRes = await client.callTool({ name: "slideos_audit_deck", arguments: {} });
      const auditData = JSON.parse(auditRes.content[0].text);
      expect(auditData.ok).toBe(true);
      expect(typeof auditData.score).toBe("number");

      const editRes = await client.callTool({
        name: "slideos_apply_edits",
        arguments: {
          expectedRevision: 1,
          reason: "Convert slide 2 to stat-grid and insert roadmap",
          operations: [
            { type: "change_layout", params: { slideIndex: 1, layout: "stat-grid" } },
            {
              type: "insert_slide",
              params: { index: 2, heading: "Roadmap", layout: "timeline", content: ["Q1\nBuild"] },
            },
          ],
        },
      });
      const editData = JSON.parse(editRes.content[0].text);
      expect(editData.ok).toBe(true);
      expect(editData.revision).toBe(2);
      expect(emittedOps).toHaveLength(2);
      expect(emittedOps[1].params.id).toMatch(/^slide-/);

      // Stale revision should be rejected cleanly
      const staleRes = await client.callTool({
        name: "slideos_apply_edits",
        arguments: {
          expectedRevision: 1,
          operations: [{ type: "change_layout", params: { slideIndex: 0, layout: "closing" } }],
        },
      });
      expect(staleRes.isError).toBe(true);
      expect(JSON.parse(staleRes.content[0].text).code).toBe("REVISION_MISMATCH");

      // Attach image via attachmentId
      const attachRes = await client.callTool({
        name: "slideos_attach_image",
        arguments: { slideIndex: 1, attachmentId: "att-1", layout: "bullets-image" },
      });
      expect(JSON.parse(attachRes.content[0].text).ok).toBe(true);
      expect(emittedOps[2]).toMatchObject({
        type: "attach_image_to_slide",
        params: { slideIndex: 1, attachmentId: "att-1", layout: "bullets-image" },
      });
    } finally {
      handle.dispose();
      await client.close();
      await server.close();
    }
  });
});
