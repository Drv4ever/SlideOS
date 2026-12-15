import { create } from "zustand";
import {
  LOCAL_AGENT_DEFAULT_MODEL,
  LOCAL_AGENT_EFFORT_ID,
  LOCAL_AGENT_IDS,
  LOCAL_AGENT_MODEL_ID,
} from "./contracts";
import {
  chatTitle,
  loadStoredChats,
  newestFirst,
  replayContext,
  saveStoredChats,
} from "./chatHistory";
import { modelKey, useEnabledAgents } from "./enabledAgents";
import { runLocalAgent } from "./localAgentClient";
import { getSlideBridge } from "./slideBridge";
import {
  diffSlides,
  keepable,
  planSlideUndo,
  reviewAfterUndo,
} from "./turnChanges";

const AGENT_KEY = "slideos:local-agent";
const MODELS_KEY = "slideos:local-agent-models";
const EFFORTS_KEY = "slideos:local-agent-efforts";

function storedAgent() {
  try {
    const val = window.localStorage.getItem(AGENT_KEY);
    return LOCAL_AGENT_IDS.find((id) => id === val) ?? "claude";
  } catch {
    return "claude";
  }
}

function storedPicks(key, pattern) {
  const picks = Object.fromEntries(
    LOCAL_AGENT_IDS.map((id) => [id, LOCAL_AGENT_DEFAULT_MODEL])
  );
  try {
    const raw = JSON.parse(window.localStorage.getItem(key) ?? "{}");
    for (const id of LOCAL_AGENT_IDS) {
      if (typeof raw?.[id] === "string" && pattern.test(raw[id])) {
        picks[id] = raw[id];
      }
    }
  } catch {
    // Use defaults
  }
  return picks;
}

function rememberPicks(key, picks) {
  try {
    window.localStorage.setItem(key, JSON.stringify(picks));
  } catch {
    // Ephemeral fallback
  }
}

function makeUuid() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function freshChat() {
  return { chatId: makeUuid(), chatCreatedAt: Date.now(), restored: false };
}

/**
 * Fold one streaming `LocalAgentEvent` into an active `AgentTurn`.
 */
export function applyAgentEvent(turn, event, now = Date.now()) {
  switch (event?.type) {
    case "text":
      return {
        ...turn,
        items: [...turn.items, { kind: "text", text: event.text }],
      };
    case "tool":
      return {
        ...turn,
        items: [
          ...turn.items,
          {
            kind: "step",
            step: {
              id: event.id,
              name: event.name,
              ...(event.action ? { action: event.action } : {}),
              status: "running",
            },
          },
        ],
      };
    case "tool-result":
      return {
        ...turn,
        items: turn.items.map((item) =>
          item.kind === "step" && item.step.id === event.id
            ? {
                ...item,
                step: {
                  ...item.step,
                  status: event.ok ? "done" : "failed",
                  ...(event.error ? { error: event.error } : {}),
                },
              }
            : item
        ),
      };
    case "done": {
      const status = event.cancelled ? "cancelled" : event.ok ? "done" : "failed";
      const items = turn.items.map((item) =>
        item.kind === "step" && item.step.status === "running"
          ? {
              ...item,
              step: { ...item.step, status: event.ok ? "done" : "failed" },
            }
          : item
      );
      return {
        ...turn,
        items,
        status,
        endedAt: now,
        ...(event.error ? { error: event.error } : {}),
      };
    }
    default:
      return turn;
  }
}

export function currentChat(state) {
  const first = state.turns[0];
  if (!first) return undefined;
  const last = state.turns[state.turns.length - 1];
  return {
    id: state.chatId,
    title: chatTitle(first.prompt),
    agent: state.agent,
    ...(state.resume ? { resume: state.resume } : {}),
    createdAt: state.chatCreatedAt,
    updatedAt: last?.endedAt ?? last?.startedAt ?? Date.now(),
    turns: state.turns,
  };
}

function archivedChats(state) {
  const current = currentChat(state);
  return newestFirst(
    current ? [current, ...state.chats.filter((c) => c.id !== current.id)] : state.chats
  );
}

let syncCallback = null;

function persist(state) {
  if (!state.liveSessionId) return;
  saveStoredChats(state.liveSessionId, archivedChats(state), syncCallback);
}

function resolveAttachmentOps(ops = [], historyTurns = [], currentAttachments = []) {
  if (!Array.isArray(ops) || ops.length === 0) return ops;
  const byId = new Map();
  for (const t of historyTurns) {
    for (const att of t.attachments || []) {
      if (att?.id && (att.dataUrl || att.thumbDataUrl)) byId.set(att.id, att);
    }
  }
  for (const att of currentAttachments || []) {
    if (att?.id && (att.dataUrl || att.thumbDataUrl)) byId.set(att.id, att);
  }

  return ops.map((op) => {
    if (op?.type !== "attach_image_to_slide" || !op?.params?.attachmentId) return op;
    const matched = byId.get(op.params.attachmentId);
    const url = matched?.dataUrl || matched?.thumbDataUrl || op.params.url;
    if (!url) return op;
    return {
      ...op,
      params: {
        ...op.params,
        url,
        thumb: matched?.thumbDataUrl || url,
        alt: op.params.alt || matched?.name || "Attached visual",
      },
    };
  });
}

let queueCounter = 0;

async function drain(set, get) {
  if (get().running) return;
  set({ running: true });
  try {
    for (;;) {
      const { queue, queuePaused } = get();
      const next = queue[0];
      if (!next || queuePaused) return;
      set({ queue: queue.slice(1) });
      await runMessage(next, set, get);
    }
  } finally {
    set({ running: false, controller: undefined, activeRunSessionId: undefined });
  }
}

async function runMessage(item, set, get) {
  const { sessionId, prompt, selection, attachments = [], chatOptions = {} } = item;
  if (get().liveSessionId !== sessionId) {
    set({
      liveSessionId: sessionId,
      resume: undefined,
      turns: [],
      chats: [],
      ...freshChat(),
    });
  }

  const { agent, resume, models, efforts, restored } = get();
  const hiddenModel =
    models[agent] && useEnabledAgents.getState().modelsOff.includes(modelKey(agent, models[agent]));
  const model = hiddenModel ? LOCAL_AGENT_DEFAULT_MODEL : models[agent];
  const effort = hiddenModel ? LOCAL_AGENT_DEFAULT_MODEL : efforts[agent];
  const replay = restored ? replayContext(get().turns) : "";

  const controller = new AbortController();
  const turnId = makeUuid();
  const runSessionId = makeUuid();
  const bridge = getSlideBridge();
  const slidesBefore = bridge?.read?.()?.slides;

  const turn = {
    id: turnId,
    agent,
    prompt,
    ...(selection?.text?.trim()
      ? {
          selection: {
            slideIndex: selection.slideIndex,
            text: selection.text.trim().slice(0, 140),
            blockRole: selection.blockRole,
          },
        }
      : {}),
    ...(attachments.length > 0 ? { attachments } : {}),
    items: [],
    status: "running",
    startedAt: Date.now(),
  };

  set((state) => ({
    turns: [...state.turns, turn],
    controller,
    activeRunSessionId: runSessionId,
    restored: false,
  }));
  persist(get());

  const updateFromEvent = (event) => {
    if (event.type === "session") {
      set({ resume: event.id });
      return;
    }
    if (event.type === "slide-ops" && Array.isArray(event.ops) && event.ops.length > 0) {
      const resolvedOps = resolveAttachmentOps(event.ops, get().turns, attachments);
      getSlideBridge()?.applyOps?.(resolvedOps);
      return;
    }
    set((state) => ({
      turns: state.turns.map((t) =>
        t.id === turnId && t.status === "running" ? applyAgentEvent(t, event) : t
      ),
    }));
    if (event.type === "done") {
      persist(get());
    }
  };

  const buildRequest = (resumeId, prefix) => {
    const deckSnapshot = getSlideBridge()?.read?.() || { title: "Presentation", slides: [], theme: {}, activeIndex: 0 };
    return {
      agent,
      sessionId: runSessionId,
      prompt: prefix + prompt,
      ...(model !== LOCAL_AGENT_DEFAULT_MODEL ? { model } : {}),
      ...(effort !== LOCAL_AGENT_DEFAULT_MODEL ? { effort } : {}),
      ...(resumeId ? { resume: resumeId } : {}),
      ...(selection ? { selection } : {}),
      ...(attachments.length > 0
        ? {
            attachments: attachments.map((a) => ({
              id: a.id,
              name: a.name,
              mimeType: a.mimeType,
              dataUrl: a.dataUrl || a.thumbDataUrl,
              thumbDataUrl: a.thumbDataUrl,
            })),
          }
        : {}),
      chatOptions,
      deck: {
        title: deckSnapshot.title || "Untitled Presentation",
        theme: deckSnapshot.theme || {},
        slides: deckSnapshot.slides || [],
        slideNotes: deckSnapshot.slideNotes || [],
        activeIndex: Number(deckSnapshot.activeIndex) || 0,
      },
    };
  };

  const attempt = async (resumeId, prefix, holdFailure) => {
    let produced = false;
    let heldFailure = null;
    await runLocalAgent(
      buildRequest(resumeId, prefix),
      (event) => {
        if (event.type === "text" || event.type === "tool" || event.type === "slide-ops") {
          produced = true;
        }
        if (event.type === "done" && !event.ok && !event.cancelled && !produced && holdFailure) {
          heldFailure = event;
          return;
        }
        updateFromEvent(event);
      },
      controller.signal
    );
    return heldFailure;
  };

  try {
    if (resume) {
      const held = await attempt(resume, "", true);
      if (held) {
        set({ resume: undefined });
        await attempt(undefined, replayContext(get().turns.slice(0, -1)), false);
      }
    } else {
      await attempt(undefined, replay, false);
    }
  } catch (err) {
    const cancelled = controller.signal.aborted || err?.name === "AbortError";
    updateFromEvent({
      type: "done",
      ok: false,
      ...(cancelled ? { cancelled: true } : { error: err?.message || "Local agent run failed." }),
    });
  } finally {
    const settledTurn = get().turns.find((t) => t.id === turnId);
    if (settledTurn?.status === "running") {
      updateFromEvent({
        type: "done",
        ok: false,
        ...(controller.signal.aborted
          ? { cancelled: true }
          : { error: "The connection ended before the agent finished." }),
      });
    }

    const slidesAfter = getSlideBridge()?.read?.()?.slides;
    if (slidesBefore && slidesAfter) {
      const changes = diffSlides(slidesBefore, slidesAfter);
      if (changes.length > 0) {
        set((state) => ({
          turns: state.turns.map((t) =>
            t.id === turnId
              ? keepable(changes)
                ? { ...t, changes, review: "pending" }
                : { ...t, reviewNote: "Changes were too large for per-turn undo; use Ctrl+Z in the editor." }
              : t
          ),
        }));
      }
    }
    persist(get());
  }
}

export const useLocalAgentStore = create((set, get) => ({
  agent: storedAgent(),
  models: storedPicks(MODELS_KEY, LOCAL_AGENT_MODEL_ID),
  efforts: storedPicks(EFFORTS_KEY, LOCAL_AGENT_EFFORT_ID),
  liveSessionId: undefined,
  activeRunSessionId: undefined,
  resume: undefined,
  turns: [],
  ...freshChat(),
  chats: [],
  queue: [],
  queuePaused: false,
  running: false,
  controller: undefined,
  focusRequest: 0,

  setAgent(agent) {
    if (!LOCAL_AGENT_IDS.includes(agent) || agent === get().agent) return;
    try {
      window.localStorage.setItem(AGENT_KEY, agent);
    } catch {
      // Ephemeral fallback
    }
    set({
      agent,
      resume: undefined,
      turns: [],
      queue: [],
      queuePaused: false,
      ...freshChat(),
      chats: archivedChats(get()),
    });
  },

  setModel(model) {
    if (!LOCAL_AGENT_MODEL_ID.test(model)) return;
    const { agent, models, efforts } = get();
    const nextModels = { ...models, [agent]: model };
    const nextEfforts = { ...efforts, [agent]: LOCAL_AGENT_DEFAULT_MODEL };
    rememberPicks(MODELS_KEY, nextModels);
    rememberPicks(EFFORTS_KEY, nextEfforts);
    set({ models: nextModels, efforts: nextEfforts });
  },

  setEffort(effort) {
    if (!LOCAL_AGENT_EFFORT_ID.test(effort)) return;
    const { agent, efforts } = get();
    const next = { ...efforts, [agent]: effort };
    rememberPicks(EFFORTS_KEY, next);
    set({ efforts: next });
  },

  async send({ sessionId, prompt, selection, attachments, chatOptions }) {
    const message = {
      id: `q${++queueCounter}`,
      sessionId,
      prompt,
      ...(selection ? { selection } : {}),
      ...(attachments?.length ? { attachments } : {}),
      ...(chatOptions ? { chatOptions } : {}),
    };
    const stale = !get().running && get().queue.some((q) => q.sessionId !== sessionId);
    set((state) => ({
      queue: [...(stale ? [] : state.queue), message],
      queuePaused: false,
    }));
    await drain(set, get);
  },

  stop() {
    set((state) => ({ queuePaused: state.queue.length > 0 }));
    get().controller?.abort();
  },

  editQueued(id, prompt) {
    const clean = String(prompt || "").trim();
    if (!clean) return;
    set((state) => ({
      queue: state.queue.map((q) => (q.id === id ? { ...q, prompt: clean } : q)),
    }));
  },

  removeQueued(id) {
    set((state) => ({ queue: state.queue.filter((q) => q.id !== id) }));
  },

  resumeQueue() {
    set({ queuePaused: false });
    void drain(set, get);
  },

  acceptTurn(id) {
    set((state) => ({
      turns: state.turns.map((t) =>
        t.id === id && t.review === "pending" ? { ...t, review: "accepted" } : t
      ),
    }));
    persist(get());
  },

  undoTurn(id) {
    const turn = get().turns.find((t) => t.id === id);
    const bridge = getSlideBridge();
    if (!turn?.changes || turn.review !== "pending" || !bridge) return;
    const currentSlides = bridge.read()?.slides || [];
    const plan = planSlideUndo(currentSlides, turn.changes);
    if (plan.ops.length > 0) {
      bridge.applyUndo(plan.ops);
    }
    const reviewNote =
      plan.kept > 0
        ? `${plan.kept === 1 ? "1 slide was" : `${plan.kept} slides were`} edited since, so ${plan.kept === 1 ? "it was" : "they were"} left intact.`
        : undefined;
    set((state) => ({
      turns: state.turns.map((t) =>
        t.id === id
          ? { ...t, review: reviewAfterUndo(plan), ...(reviewNote ? { reviewNote } : {}) }
          : t
      ),
    }));
    persist(get());
  },

  openSession(sessionId, initialThreads = null, onThreadsChange = null) {
    syncCallback = onThreadsChange;
    if (get().liveSessionId === sessionId || get().running) return;
    const saved = loadStoredChats(sessionId, initialThreads);
    set({
      liveSessionId: sessionId,
      resume: undefined,
      turns: [],
      chats: saved,
      queue: [],
      queuePaused: false,
      ...freshChat(),
    });
  },

  hydrateThreads(sessionId, initialThreads = null, onThreadsChange = null) {
    syncCallback = onThreadsChange;
    if (get().liveSessionId !== sessionId || get().turns.length > 0) return;
    if (Array.isArray(initialThreads) && initialThreads.length > 0) {
      set({ chats: newestFirst(initialThreads.filter((c) => c && Array.isArray(c.turns))) });
    }
  },

  openChat(id) {
    const state = get();
    if (state.running) return;
    const chat = state.chats.find((c) => c.id === id);
    if (!chat) return;
    set({
      agent: LOCAL_AGENT_IDS.includes(chat.agent) ? chat.agent : state.agent,
      resume: chat.resume,
      turns: chat.turns || [],
      chatId: chat.id,
      chatCreatedAt: chat.createdAt || Date.now(),
      restored: true,
      queue: [],
      queuePaused: false,
      chats: newestFirst(archivedChats(state).filter((c) => c.id !== chat.id)),
    });
  },

  deleteChat(id) {
    const state = get();
    if (id === state.chatId) {
      if (state.running) return;
      set({ resume: undefined, turns: [], queue: [], queuePaused: false, ...freshChat() });
    } else {
      set({ chats: state.chats.filter((c) => c.id !== id) });
    }
    persist(get());
  },

  reset() {
    if (get().running) return;
    set({
      resume: undefined,
      turns: [],
      queue: [],
      queuePaused: false,
      ...freshChat(),
      chats: archivedChats(get()),
    });
  },

  requestFocus() {
    set((state) => ({ focusRequest: state.focusRequest + 1 }));
  },
}));
