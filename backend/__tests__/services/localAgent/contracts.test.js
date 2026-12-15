import {
  clipText,
  LOCAL_AGENT_IDS,
  LOCAL_AGENT_RUN_REQUEST_SCHEMA,
  LOCAL_AGENT_SETUP_REQUEST_SCHEMA,
  usesAcpProtocol,
} from "../../../src/services/local-agent/contracts.js";

describe("local-agent contracts", () => {
  test("validates run requests strictly and rejects bad models or extra keys", () => {
    const valid = LOCAL_AGENT_RUN_REQUEST_SCHEMA.safeParse({
      agent: "claude",
      sessionId: "deck-123",
      prompt: "Improve slide 2",
      model: "sonnet",
      effort: "high",
      resume: "sess_abc-123",
      deck: {
        title: "Pitch",
        slides: [{ id: "s1", heading: "Intro", content: ["Sub"] }],
        activeIndex: 0,
      },
      selection: { slideIndex: 0, text: "Intro", blockRole: "heading" },
    });
    expect(valid.success).toBe(true);

    const badModel = LOCAL_AGENT_RUN_REQUEST_SCHEMA.safeParse({
      agent: "claude",
      sessionId: "deck-123",
      prompt: "Hi",
      model: "bad model with spaces",
    });
    expect(badModel.success).toBe(false);

    const extraField = LOCAL_AGENT_RUN_REQUEST_SCHEMA.safeParse({
      agent: "codex",
      sessionId: "deck-123",
      prompt: "Hi",
      injectedFlag: true,
    });
    expect(extraField.success).toBe(false);
  });

  test("validates setup requests and protocol helpers", () => {
    expect(LOCAL_AGENT_IDS).toEqual(["claude", "codex", "antigravity", "opencode"]);
    expect(
      LOCAL_AGENT_SETUP_REQUEST_SCHEMA.safeParse({ agent: "antigravity", action: "login" }).success
    ).toBe(true);
    expect(
      LOCAL_AGENT_SETUP_REQUEST_SCHEMA.safeParse({ agent: "unknown", action: "install" }).success
    ).toBe(false);

    expect(usesAcpProtocol("antigravity")).toBe(true);
    expect(usesAcpProtocol("opencode")).toBe(true);
    expect(usesAcpProtocol("claude")).toBe(false);
    expect(usesAcpProtocol("codex")).toBe(false);
    expect(clipText("  hello   world  ", 8)).toBe("hello w…");
  });
});
