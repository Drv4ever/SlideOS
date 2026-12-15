import { describe, it, expect, beforeEach, vi } from "vitest";

const mockRunLocalAgent = vi.fn();

vi.mock("../../features/local-agent/localAgentClient", () => ({
  runLocalAgent: (...args) => mockRunLocalAgent(...args),
  listLocalAgents: vi.fn().mockResolvedValue({ enabled: true, agents: [] }),
  setupLocalAgent: vi.fn(),
}));

import {
  applyAgentEvent,
  useLocalAgentStore,
} from "../../features/local-agent/localAgentStore";
import { setSlideBridge } from "../../features/local-agent/slideBridge";
import { runSlideUndoOps } from "../../features/local-agent/turnChanges";

describe("localAgentStore", () => {
  let slidesState;

  beforeEach(() => {
    localStorage.clear();
    mockRunLocalAgent.mockReset();
    slidesState = [
      { id: "s1", heading: "Intro", layout: "title-slide", content: ["Sub"] },
      { id: "s2", heading: "Metrics", layout: "content-only", content: ["10x"] },
    ];
    setSlideBridge({
      read: () => ({ title: "Pitch", theme: {}, slides: slidesState, slideNotes: [], activeIndex: 0 }),
      applyOps: (ops) => {
        for (const op of ops) {
          if (op.type === "change_layout") {
            slidesState = slidesState.map((s, idx) =>
              idx === op.params.slideIndex ? { ...s, layout: op.params.layout } : s
            );
          }
        }
      },
      applyUndo: (undoOps) => {
        slidesState = runSlideUndoOps(slidesState, undoOps);
      },
      jumpTo: vi.fn(),
    });

    useLocalAgentStore.setState({
      agent: "claude",
      resume: undefined,
      turns: [],
      chats: [],
      queue: [],
      queuePaused: false,
      running: false,
      controller: undefined,
      liveSessionId: "deck-1",
    });
  });

  it("applyAgentEvent folds text, tool, tool-result, and done cleanly", () => {
    let turn = { id: "t1", agent: "claude", prompt: "Audit", items: [], status: "running" };
    turn = applyAgentEvent(turn, { type: "tool", id: "c1", name: "slideos_audit_deck" });
    expect(turn.items[0].step.status).toBe("running");

    turn = applyAgentEvent(turn, { type: "tool-result", id: "c1", ok: true });
    expect(turn.items[0].step.status).toBe("done");

    turn = applyAgentEvent(turn, { type: "text", text: "Deck looks solid." });
    turn = applyAgentEvent(turn, { type: "done", ok: true }, 2000);
    expect(turn.status).toBe("done");
    expect(turn.endedAt).toBe(2000);
  });

  it("streams slide-ops live, populates TurnReview changes, and supports selective undoTurn", async () => {
    mockRunLocalAgent.mockImplementation(async (_req, onEvent) => {
      onEvent({ type: "session", id: "claude-sess-1" });
      onEvent({ type: "tool", id: "t1", name: "slideos_apply_edits" });
      onEvent({
        type: "slide-ops",
        ops: [{ type: "change_layout", params: { slideIndex: 1, layout: "stat-grid" } }],
      });
      onEvent({ type: "tool-result", id: "t1", ok: true });
      onEvent({ type: "text", text: "Switched Slide 2 to stat-grid." });
      onEvent({ type: "done", ok: true });
    });

    await useLocalAgentStore.getState().send({
      sessionId: "deck-1",
      prompt: "Switch slide 2 to stat-grid",
    });

    const state = useLocalAgentStore.getState();
    expect(state.resume).toBe("claude-sess-1");
    expect(slidesState[1].layout).toBe("stat-grid");
    expect(state.turns[0].changes).toHaveLength(1);
    expect(state.turns[0].review).toBe("pending");

    useLocalAgentStore.getState().undoTurn(state.turns[0].id);
    expect(slidesState[1].layout).toBe("content-only");
    expect(useLocalAgentStore.getState().turns[0].review).toBe("undone");
  });

  it("retries without resume using replayContext if a resumed session fails before output", async () => {
    useLocalAgentStore.setState({
      resume: "stale-sess-id",
      turns: [
        {
          id: "prev",
          agent: "claude",
          prompt: "First question",
          items: [{ kind: "text", text: "First answer" }],
          status: "done",
        },
      ],
    });

    let call = 0;
    mockRunLocalAgent.mockImplementation(async (req, onEvent) => {
      call += 1;
      if (call === 1) {
        expect(req.resume).toBe("stale-sess-id");
        onEvent({ type: "done", ok: false, error: "Session expired" });
        return;
      }
      expect(req.resume).toBeUndefined();
      expect(req.prompt).toContain("First question");
      onEvent({ type: "session", id: "fresh-sess-id" });
      onEvent({ type: "text", text: "Picked back up!" });
      onEvent({ type: "done", ok: true });
    });

    await useLocalAgentStore.getState().send({
      sessionId: "deck-1",
      prompt: "Follow up",
    });

    expect(call).toBe(2);
    expect(useLocalAgentStore.getState().resume).toBe("fresh-sess-id");
    expect(useLocalAgentStore.getState().turns[1].status).toBe("done");
  });

  it("queues messages while busy, pauses on stop, and resumes cleanly", async () => {
    let releaseFirst;
    let runCount = 0;
    mockRunLocalAgent.mockImplementation(async (req, onEvent, signal) => {
      runCount += 1;
      if (runCount === 1) {
        await new Promise((resolve) => {
          releaseFirst = resolve;
          signal.addEventListener("abort", () => {
            onEvent({ type: "done", ok: false, cancelled: true });
            resolve();
          });
        });
      } else {
        onEvent({ type: "text", text: `Done: ${req.prompt}` });
        onEvent({ type: "done", ok: true });
      }
    });

    const firstPromise = useLocalAgentStore.getState().send({
      sessionId: "deck-1",
      prompt: "First",
    });
    const secondPromise = useLocalAgentStore.getState().send({
      sessionId: "deck-1",
      prompt: "Second",
    });

    expect(useLocalAgentStore.getState().queue).toHaveLength(1);
    useLocalAgentStore.getState().stop();
    await Promise.all([firstPromise, secondPromise]);

    expect(useLocalAgentStore.getState().queuePaused).toBe(true);
    expect(useLocalAgentStore.getState().queue[0].prompt).toBe("Second");

    useLocalAgentStore.getState().resumeQueue();
    await vi.waitFor(() => {
      expect(useLocalAgentStore.getState().running).toBe(false);
      expect(useLocalAgentStore.getState().queue).toHaveLength(0);
    });
    expect(useLocalAgentStore.getState().turns).toHaveLength(2);
    releaseFirst?.();
  });
});
