import fs from "fs/promises";
import os from "os";
import path from "path";
import {
  buildAcpModels,
  parseTomlTopLevelString,
  readClaudeModels,
  readCodexModels,
} from "../../../src/services/local-agent/modelsDiscovery.js";

describe("modelsDiscovery", () => {
  test("parseTomlTopLevelString reads top-level keys without reading table keys", () => {
    const toml = `
model = "gpt-6-luna"
model_reasoning_effort = 'high'

[mcp_servers.slideos]
model = "should-ignore"
`;
    expect(parseTomlTopLevelString(toml, "model")).toBe("gpt-6-luna");
    expect(parseTomlTopLevelString(toml, "model_reasoning_effort")).toBe("high");
  });

  test("readCodexModels parses models_cache.json visibility, priority, efforts, and config.toml default", async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "codex-home-"));
    try {
      await fs.writeFile(
        path.join(tmp, "config.toml"),
        'model = "gpt-6-luna"\nmodel_reasoning_effort = "high"\n',
        "utf8"
      );
      await fs.writeFile(
        path.join(tmp, "models_cache.json"),
        JSON.stringify({
          models: [
            {
              slug: "hidden-model",
              visibility: "hide",
              priority: 0,
            },
            {
              slug: "gpt-5.6-terra",
              display_name: "GPT 5.6 Terra",
              description: "Fast reasoning",
              visibility: "list",
              priority: 2,
              supported_reasoning_levels: [{ effort: "low" }, { effort: "medium" }],
            },
            {
              slug: "gpt-6-luna",
              display_name: "GPT 6 Luna",
              description: "Flagship model",
              visibility: "list",
              priority: 1,
              supported_reasoning_levels: [{ effort: "medium" }, { effort: "high" }, { effort: "xhigh" }],
            },
          ],
        }),
        "utf8"
      );

      const models = await readCodexModels({ CODEX_HOME: tmp });
      expect(models.map((m) => m.id)).toEqual(["default", "gpt-6-luna", "gpt-5.6-terra"]);
      expect(models[0].description).toContain("GPT 6 Luna");
      expect(models[0].efforts[0].description).toContain("High");
      expect(models[1].efforts.map((e) => e.id)).toEqual(["default", "medium", "high", "xhigh"]);
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });

  test("readClaudeModels includes configured custom model and effort choices", async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "claude-home-"));
    try {
      await fs.writeFile(
        path.join(tmp, "settings.json"),
        JSON.stringify({ model: "claude-opus-4-6" }),
        "utf8"
      );
      const models = await readClaudeModels({ CLAUDE_CONFIG_DIR: tmp });
      expect(models[0].id).toBe("default");
      expect(models[0].description).toContain("claude-opus-4-6");
      expect(models.some((m) => m.id === "claude-opus-4-6")).toBe(true);
      expect(models[0].efforts.map((e) => e.id)).toEqual(["default", "low", "medium", "high", "xhigh"]);
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });

  test("buildAcpModels extracts provider groups and effort options", () => {
    const models = buildAcpModels("opencode", [
      {
        id: "model",
        kind: "model",
        current: "opencode/big-pickle",
        values: [
          { id: "opencode/big-pickle", label: "Big Pickle", description: "Free model" },
          { id: "anthropic/claude-sonnet", label: "Claude Sonnet", description: "", group: "anthropic" },
        ],
      },
      {
        id: "effort",
        kind: "effort",
        current: "medium",
        values: [{ id: "low", label: "Low", description: "Fast" }],
      },
    ]);

    expect(models[0].description).toContain("Big Pickle");
    expect(models[1].group).toBe("opencode");
    expect(models[2].group).toBe("anthropic");
    expect(models[1].efforts.map((e) => e.id)).toEqual(["default", "low"]);
  });
});
