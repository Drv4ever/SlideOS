import { stripHeavyImagePayloads } from "../../utils/imageAttachment";

const STORAGE_PREFIX = "slideos_local_agent_chats_";
const MAX_CHATS = 20;
const MAX_TURNS_PER_CHAT = 40;
const REPLAY_TURN_LIMIT = 8;

export function chatStorageKey(sessionId) {
  return `${STORAGE_PREFIX}${sessionId || "draft"}`;
}

export function chatTitle(prompt = "") {
  const clean = String(prompt || "").replace(/\s+/g, " ").trim();
  if (!clean) return "New Chat";
  return clean.length <= 42 ? clean : `${clean.slice(0, 41)}…`;
}

export function newestFirst(chats = []) {
  return [...chats].sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
}

/**
 * Strip heavy image dataUrls and turn diffs if too large before saving to
 * localStorage or MongoDB `Presentation.copilotThreads`.
 */
export function compactChatForStorage(chat) {
  return {
    id: chat.id,
    title: chat.title || "New Chat",
    agent: chat.agent,
    ...(chat.resume ? { resume: chat.resume } : {}),
    createdAt: chat.createdAt,
    updatedAt: chat.updatedAt,
    turns: (chat.turns || []).slice(-MAX_TURNS_PER_CHAT).map((turn) => ({
      ...turn,
      ...(Array.isArray(turn.attachments)
        ? { attachments: stripHeavyImagePayloads(turn.attachments) }
        : {}),
      // Keep compact metadata for persisted diffs without exceeding storage quota
      ...(turn.changes && JSON.stringify(turn.changes).length > 80_000
        ? { changes: undefined, reviewNote: turn.reviewNote || "Large deck diff archived" }
        : {}),
    })),
  };
}

export function loadStoredChats(sessionId, initialThreads = null) {
  if (Array.isArray(initialThreads) && initialThreads.length > 0) {
    return newestFirst(initialThreads.filter((c) => c && Array.isArray(c.turns)));
  }
  try {
    const raw = window.localStorage.getItem(chatStorageKey(sessionId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? newestFirst(parsed.filter((c) => c && Array.isArray(c.turns)))
      : [];
  } catch {
    return [];
  }
}

export function saveStoredChats(sessionId, chats = [], onThreadsChange = null) {
  const compact = newestFirst(chats).slice(0, MAX_CHATS).map(compactChatForStorage);
  try {
    window.localStorage.setItem(chatStorageKey(sessionId), JSON.stringify(compact));
  } catch {
    // Ignore localStorage quota overflow gracefully
  }
  onThreadsChange?.(compact);
}

/**
 * Summarize recent turns when a reopened chat or expired `resume` ID needs to
 * restart on a fresh agent process.
 */
export function replayContext(turns = []) {
  const settled = turns.filter((t) => t.status && t.status !== "running").slice(-REPLAY_TURN_LIMIT);
  if (settled.length === 0) return "";

  const blocks = settled.map((turn) => {
    const reply = (turn.items || [])
      .filter((i) => i.kind === "text")
      .map((i) => i.text.trim())
      .filter(Boolean)
      .join("\n\n");
    const parts = [`User: ${turn.prompt}`];
    if (reply) parts.push(`Assistant: ${reply}`);
    return parts.join("\n");
  });

  return `Previous conversation context (resumed after restart):\n\n${blocks.join("\n\n---\n\n")}\n\n---\n\n`;
}
