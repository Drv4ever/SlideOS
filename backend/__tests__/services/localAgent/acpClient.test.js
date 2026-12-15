import {
  chooseAcpPermissionOutcome,
  extractAcpConfigSelects,
  extractAcpToolFailure,
  formatAcpToolName,
  resolveSlideosMcpToolName,
  SLIDEOS_MCP_TOOLS,
} from "../../../src/services/local-agent/acpClient.js";

describe("acpClient permission gating & config helpers", () => {
  const makeRequest = (title, kind = "execute") => ({
    sessionId: "s1",
    toolCall: { toolCallId: "t1", title, kind },
    options: [
      { optionId: "allow", name: "Allow", kind: "allow_once" },
      { optionId: "reject", name: "Reject", kind: "reject_once" },
    ],
  });

  test("allows every SlideOS MCP tool across Antigravity and OpenCode naming formats", () => {
    for (const suffix of SLIDEOS_MCP_TOOLS) {
      const full = `slideos_${suffix}`;
      for (const title of [
        full,
        `slideos/${full}`,
        `mcp_slideos_${full}`,
        `mcp__slideos__${full}`,
        `Run mcp_slideos_${full}`,
      ]) {
        expect(resolveSlideosMcpToolName(title)).toBe(full);
        expect(chooseAcpPermissionOutcome(makeRequest(title, "execute"), false)).toEqual({
          outcome: { outcome: "selected", optionId: "allow" },
        });
      }
    }
  });

  test("rejects arbitrary shell commands, file writes, and probe-mode requests", () => {
    expect(resolveSlideosMcpToolName("rm -rf /tmp")).toBeNull();
    expect(resolveSlideosMcpToolName("cat slideos_notes.txt")).toBeNull();

    expect(
      chooseAcpPermissionOutcome(makeRequest("ls -la ~/.ssh", "execute"), false)
    ).toEqual({ outcome: { outcome: "selected", optionId: "reject" } });

    expect(
      chooseAcpPermissionOutcome(makeRequest("Edit package.json", "edit"), false)
    ).toEqual({ outcome: { outcome: "selected", optionId: "reject" } });

    expect(
      chooseAcpPermissionOutcome(makeRequest("slideos/slideos_read_deck", "read"), true)
    ).toEqual({ outcome: { outcome: "selected", optionId: "reject" } });

    expect(formatAcpToolName("Edit slides.md", "edit")).toBe("file_change");
    expect(formatAcpToolName("slideos/slideos_audit_deck", "other")).toBe("slideos_audit_deck");
  });

  test("extracts grouped and ungrouped model and thought_level ConfigSelects", () => {
    const selects = extractAcpConfigSelects([
      {
        id: "model",
        type: "select",
        category: "model",
        currentValue: "gemini-4-hydrogen",
        options: [
          {
            name: "Gemini",
            options: [
              { value: "gemini-4-hydrogen", name: "Gemini 4 Hydrogen", description: "Fast" },
            ],
          },
          {
            name: "Claude",
            options: [{ value: "claude-sonnet", name: "Claude Sonnet", description: "Balanced" }],
          },
        ],
      },
      {
        id: "thought_level",
        type: "select",
        category: "thought_level",
        currentValue: "medium",
        options: [
          { value: "low", name: "Low", description: "Fastest" },
          { value: "medium", name: "Medium", description: "Balanced" },
        ],
      },
    ]);

    expect(selects).toHaveLength(2);
    expect(selects[0]).toMatchObject({ id: "model", kind: "model", current: "gemini-4-hydrogen" });
    expect(selects[0].values).toEqual([
      { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen", description: "Fast", group: "Gemini" },
      { id: "claude-sonnet", label: "Claude Sonnet", description: "Balanced", group: "Claude" },
    ]);
    expect(selects[1]).toMatchObject({ id: "thought_level", kind: "effort", current: "medium" });
  });

  test("detects MCP tool failures embedded inside completed ACP tool payloads", () => {
    expect(
      extractAcpToolFailure({
        status: "completed",
        content: [{ type: "content", content: { type: "text", text: '{"ok":false,"error":"Revision mismatch"}' } }],
      })
    ).toBe("Revision mismatch");

    expect(
      extractAcpToolFailure({
        status: "completed",
        rawOutput: { isError: true, error: "Bad slide index" },
      })
    ).toBe("Bad slide index");

    expect(
      extractAcpToolFailure({
        status: "completed",
        content: [{ type: "content", content: { type: "text", text: '{"ok":true}' } }],
      })
    ).toBeNull();
  });
});
