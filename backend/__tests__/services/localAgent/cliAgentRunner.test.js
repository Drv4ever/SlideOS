import {
  buildClaudeAgentArgs,
  buildCodexAgentArgs,
  parseClaudeEventLine,
  parseCodexEventLine,
} from "../../../src/services/local-agent/cliAgentRunner.js";

describe("cliAgentRunner args & NDJSON event translation", () => {
  test("buildClaudeAgentArgs locks tools strictly to slideos MCP and passes model/effort/resume", () => {
    const args = buildClaudeAgentArgs({
      mcpServerPath: "/app/slideosMcpServer.js",
      sessionUrl: "http://127.0.0.1:4444",
      sessionToken: "tok_123",
      model: "opus",
      effort: "high",
      resume: "sess_abc",
      hasImages: true,
    });

    expect(args).toContain("--strict-mcp-config");
    expect(args).toContain("--tools");
    const allowedIdx = args.indexOf("--allowedTools");
    expect(args[allowedIdx + 1]).toBe("mcp__slideos");
    expect(args).toContain("--model");
    expect(args).toContain("opus");
    expect(args).toContain("--effort");
    expect(args).toContain("high");
    expect(args).toContain("--resume");
    expect(args).toContain("sess_abc");
    expect(args).toContain("--input-format");

    const mcpIdx = args.indexOf("--mcp-config");
    const mcpCfg = JSON.parse(args[mcpIdx + 1]);
    expect(mcpCfg.mcpServers.slideos.env).toEqual({
      SLIDEOS_SESSION_URL: "http://127.0.0.1:4444",
      SLIDEOS_SESSION_TOKEN: "tok_123",
    });
  });

  test("buildCodexAgentArgs pre-approves slideos MCP in read-only sandbox and supports resume", () => {
    const args = buildCodexAgentArgs({
      mcpServerPath: "/app/slideosMcpServer.js",
      sessionUrl: "http://127.0.0.1:5555",
      sessionToken: "tok_xyz",
      model: "gpt-6-luna",
      effort: "xhigh",
      resume: "thread_789",
      imagePaths: ["/tmp/img1.png"],
    });

    expect(args[0]).toBe("exec");
    expect(args[1]).toBe("resume");
    expect(args).toContain('sandbox_mode="read-only"');
    expect(args).toContain('mcp_servers.slideos.default_tools_approval_mode="approve"');
    expect(args).toContain('model="gpt-6-luna"');
    expect(args).toContain('model_reasoning_effort="xhigh"');
    expect(args).toContain("-i");
    expect(args).toContain("/tmp/img1.png");
    expect(args.slice(-2)).toEqual(["thread_789", "-"]);
  });

  test("parseClaudeEventLine extracts session, text, stripped tool names, tool-result, and done", () => {
    expect(
      parseClaudeEventLine(JSON.stringify({ type: "system", subtype: "init", session_id: "c_1" }))
    ).toEqual([{ type: "session", id: "c_1" }]);

    expect(
      parseClaudeEventLine(
        JSON.stringify({
          type: "assistant",
          message: {
            content: [
              { type: "text", text: "Auditing your deck now." },
              {
                type: "tool_use",
                id: "tu_1",
                name: "mcp__slideos__slideos_apply_edits",
                input: { reason: "Switch to timeline" },
              },
            ],
          },
        })
      )
    ).toEqual([
      { type: "text", text: "Auditing your deck now." },
      { type: "tool", id: "tu_1", name: "slideos_apply_edits", action: "Switch to timeline" },
    ]);

    expect(
      parseClaudeEventLine(
        JSON.stringify({
          type: "user",
          message: { content: [{ type: "tool_result", tool_use_id: "tu_1", is_error: false }] },
        })
      )
    ).toEqual([{ type: "tool-result", id: "tu_1", ok: true }]);

    expect(parseClaudeEventLine(JSON.stringify({ type: "result", is_error: false }))).toEqual([
      { type: "done", ok: true },
    ]);
  });

  test("parseCodexEventLine extracts thread_id, mcp_tool_call, agent_message, and turn completion", () => {
    expect(
      parseCodexEventLine(JSON.stringify({ type: "thread.started", thread_id: "th_99" }))
    ).toEqual([{ type: "session", id: "th_99" }]);

    expect(
      parseCodexEventLine(
        JSON.stringify({
          type: "item.started",
          item: {
            id: "item_1",
            type: "mcp_tool_call",
            tool: "slideos_audit_deck",
            arguments: {},
          },
        })
      )
    ).toEqual([{ type: "tool", id: "item_1", name: "slideos_audit_deck" }]);

    expect(
      parseCodexEventLine(
        JSON.stringify({
          type: "item.completed",
          item: { id: "item_1", type: "mcp_tool_call", tool: "slideos_audit_deck", status: "completed" },
        })
      )
    ).toEqual([{ type: "tool-result", id: "item_1", ok: true }]);

    expect(
      parseCodexEventLine(
        JSON.stringify({
          type: "item.completed",
          item: { id: "msg_1", type: "agent_message", text: "Updated Slide 2 to stat-grid." },
        })
      )
    ).toEqual([{ type: "text", text: "Updated Slide 2 to stat-grid." }]);

    expect(parseCodexEventLine(JSON.stringify({ type: "turn.completed" }))).toEqual([
      { type: "done", ok: true },
    ]);
  });
});
