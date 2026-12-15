export const LOCAL_AGENT_IDS = ["claude", "codex", "antigravity", "opencode"];

export const LOCAL_AGENT_NAMES = Object.freeze({
  claude: "Claude",
  codex: "Codex",
  antigravity: "Antigravity",
  opencode: "OpenCode",
});

export const LOCAL_AGENT_BLURBS = Object.freeze({
  claude: "Claude Code CLI on this PC",
  codex: "OpenAI Codex CLI (ChatGPT login)",
  antigravity: "Antigravity CLI (ACP)",
  opencode: "OpenCode CLI (local & free models)",
});

export const LOCAL_AGENT_DEFAULT_MODEL = "default";
export const LOCAL_AGENT_MODEL_ID = /^[A-Za-z0-9._:/#@+[\]-]{1,128}$/;
export const LOCAL_AGENT_EFFORT_ID = /^[A-Za-z0-9._-]{1,32}$/;
export const LOCAL_AGENT_PROMPT_MAX = 20_000;
export const LOCAL_AGENT_SELECTION_MAX = 8_000;
