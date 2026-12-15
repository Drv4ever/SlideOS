import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const mockListLocalAgents = vi.fn();
const mockRunLocalAgent = vi.fn();
const mockSetupLocalAgent = vi.fn();

vi.mock("../../features/local-agent/localAgentClient", () => ({
  listLocalAgents: (...args) => mockListLocalAgents(...args),
  runLocalAgent: (...args) => mockRunLocalAgent(...args),
  setupLocalAgent: (...args) => mockSetupLocalAgent(...args),
  cancelLocalAgentRun: vi.fn(),
  cancelLocalAgentSetup: vi.fn(),
}));

import SlideAgentSidebar from "../../components/agent/SlideAgentSidebar";
import { useLocalAgentStore } from "../../features/local-agent/localAgentStore";
import { useEnabledAgents } from "../../features/local-agent/enabledAgents";

describe("SlideAgentSidebar (Underleaf-parity Local Agent)", () => {
  const defaultSlides = [
    { id: "s1", heading: "Intro", layout: "title-slide", content: ["Subtitle"] },
    { id: "s2", heading: "Traction", layout: "content-only", content: ["10x growth"] },
  ];

  const readyAgents = {
    enabled: true,
    agents: [
      {
        id: "claude",
        name: "Claude",
        available: true,
        signedIn: true,
        models: [{ id: "default", label: "Default", description: "Your Claude setting: Sonnet" }],
      },
      {
        id: "codex",
        name: "Codex",
        available: false,
        models: [{ id: "default", label: "Default", description: "Whatever Codex is set to" }],
      },
    ],
  };

  beforeEach(() => {
    localStorage.clear();
    mockListLocalAgents.mockReset();
    mockRunLocalAgent.mockReset();
    mockSetupLocalAgent.mockReset();
    useEnabledAgents.setState({ off: [], modelsOff: [] });
    useLocalAgentStore.setState({
      agent: "claude",
      liveSessionId: undefined,
      resume: undefined,
      turns: [],
      chats: [],
      queue: [],
      queuePaused: false,
      running: false,
      controller: undefined,
    });
  });

  it("renders onboarding setup with Install / Sign-In and OAuth link when no local agent is ready", async () => {
    mockListLocalAgents.mockResolvedValue({
      enabled: true,
      agents: [
        { id: "claude", name: "Claude", available: false, models: [] },
        { id: "codex", name: "Codex", available: true, signedIn: false, models: [] },
      ],
    });

    mockSetupLocalAgent.mockImplementation(async (_req, onEvent) => {
      onEvent({ type: "log", text: "Opening sign-in page..." });
      onEvent({ type: "link", url: "https://auth.example.com/login" });
      onEvent({ type: "done", ok: true });
    });

    render(
      <SlideAgentSidebar
        open={true}
        onOpenChange={vi.fn()}
        slides={defaultSlides}
        activeIndex={0}
        presentationId="deck-setup"
        onApplyActions={vi.fn()}
        onOpenPitchDoctor={vi.fn()}
      />
    );

    expect(await screen.findByText("Connect a local AI assistant")).toBeInTheDocument();
    expect(screen.getByText("Install")).toBeInTheDocument();
    const signInBtn = screen.getByText("Sign in");
    fireEvent.click(signInBtn);

    await waitFor(() => expect(mockSetupLocalAgent).toHaveBeenCalledTimes(1));
  });

  it("shows an actionable offline banner with Retry Scan instead of an infinite spinner loop when discovery fails", async () => {
    mockListLocalAgents.mockResolvedValue({
      enabled: false,
      agents: [],
      backendOffline: true,
      needsBridge: true,
      error: "Cannot reach SlideOS backend at http://localhost:5000/api.",
    });

    const { container } = render(
      <SlideAgentSidebar
        open={true}
        onOpenChange={vi.fn()}
        slides={defaultSlides}
        activeIndex={0}
        presentationId="deck-offline"
        onApplyActions={vi.fn()}
        onOpenPitchDoctor={vi.fn()}
      />
    );

    expect(await screen.findByText("Could not scan local assistants")).toBeInTheDocument();
    expect(screen.getByText(/Cannot reach SlideOS backend/)).toBeInTheDocument();
    expect(screen.queryByText("Installed and ready")).not.toBeInTheDocument();
    expect(container.querySelectorAll(".animate-spin")).toHaveLength(0);
    // Shares the single initial discovery scan rather than looping in onboarding
    expect(mockListLocalAgents).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Retry Scan/i }));
    await waitFor(() => expect(mockListLocalAgents).toHaveBeenCalledTimes(2));
  });

  it("streams live tool steps, applies slide-ops, renders Diff review, and supports Undo/Accept", async () => {
    const onApplyActions = vi.fn();
    const onApplyUndoOps = vi.fn();
    const onJumpToSlide = vi.fn();

    mockListLocalAgents.mockResolvedValue(readyAgents);

    let view;
    onApplyActions.mockImplementation((ops) => {
      if (ops.some((o) => o.type === "change_layout")) {
        const mutatedSlides = [
          defaultSlides[0],
          { ...defaultSlides[1], layout: "stat-grid" },
        ];
        view.rerender(
          <SlideAgentSidebar
            open={true}
            onOpenChange={vi.fn()}
            slides={mutatedSlides}
            activeIndex={1}
            presentationId="deck-review"
            onApplyActions={onApplyActions}
            onApplyUndoOps={onApplyUndoOps}
            onJumpToSlide={onJumpToSlide}
            onOpenPitchDoctor={vi.fn()}
          />
        );
      }
    });

    mockRunLocalAgent.mockImplementation(async (_req, onEvent) => {
      onEvent({ type: "session", id: "claude-s1" });
      onEvent({ type: "tool", id: "call-1", name: "slideos_audit_deck" });
      onEvent({ type: "tool-result", id: "call-1", ok: true });
      onEvent({
        type: "slide-ops",
        ops: [{ type: "change_layout", params: { slideIndex: 1, layout: "stat-grid" } }],
      });
      onEvent({ type: "text", text: "Converted Slide 2 to stat-grid." });
      onEvent({ type: "done", ok: true });
    });

    view = render(
      <SlideAgentSidebar
        open={true}
        onOpenChange={vi.fn()}
        slides={defaultSlides}
        activeIndex={1}
        presentationId="deck-review"
        onApplyActions={onApplyActions}
        onApplyUndoOps={onApplyUndoOps}
        onJumpToSlide={onJumpToSlide}
        onOpenPitchDoctor={vi.fn()}
      />
    );

    const input = await screen.findByPlaceholderText(/Ask your local agent/i);
    fireEvent.change(input, { target: { value: "Switch slide 2 to stat-grid" } });
    fireEvent.click(screen.getByLabelText("Send message"));

    await waitFor(() => expect(onApplyActions).toHaveBeenCalledTimes(1));
    expect(onApplyActions.mock.calls[0][0]).toEqual([
      { type: "change_layout", params: { slideIndex: 1, layout: "stat-grid" } },
    ]);

    expect(await screen.findByText("Converted Slide 2 to stat-grid.")).toBeInTheDocument();
    expect(await screen.findByText("Changed 1 slide")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Diff"));
    expect(screen.getByText("stat-grid")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Jump"));
    expect(onJumpToSlide).toHaveBeenCalledWith("s2");

    fireEvent.click(screen.getByText("Undo"));
    expect(onApplyUndoOps).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Undone")).toBeInTheDocument();
  });

  it("supports pasting images into composer, image-only send, and resolving attach_image_to_slide", async () => {
    const onApplyActions = vi.fn();
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    const origImage = globalThis.Image;
    const origCreateElement = document.createElement.bind(document);

    URL.createObjectURL = vi.fn(() => "blob:mock-paste");
    URL.revokeObjectURL = vi.fn();
    globalThis.Image = class MockImage {
      constructor() {
        this.naturalWidth = 800;
        this.naturalHeight = 600;
      }
      set src(_val) {
        queueMicrotask(() => this.onload?.());
      }
    };
    const fakeCtx = { drawImage: vi.fn(), fillStyle: "", fillRect: vi.fn() };
    const createSpy = vi.spyOn(document, "createElement").mockImplementation((tag) => {
      if (tag === "canvas") {
        return {
          width: 0,
          height: 0,
          getContext: () => fakeCtx,
          toDataURL: (mime) =>
            mime === "image/png"
              ? "data:image/png;base64,FULLRESDATA"
              : "data:image/jpeg;base64,THUMBDATA",
        };
      }
      return origCreateElement(tag);
    });

    mockListLocalAgents.mockResolvedValue(readyAgents);

    let sentRequest = null;
    mockRunLocalAgent.mockImplementation(async (req, onEvent) => {
      sentRequest = req;
      const att = req.attachments?.[0];
      onEvent({
        type: "slide-ops",
        ops: [
          {
            type: "attach_image_to_slide",
            params: {
              slideIndex: 1,
              attachmentId: att?.id,
              alt: "chart.png",
              layout: "bullets-image",
            },
          },
        ],
      });
      onEvent({ type: "text", text: "Placed your chart onto Slide 2." });
      onEvent({ type: "done", ok: true });
    });

    try {
      render(
        <SlideAgentSidebar
          open={true}
          onOpenChange={vi.fn()}
          slides={defaultSlides}
          activeIndex={1}
          presentationId="deck-images"
          onApplyActions={onApplyActions}
          onOpenPitchDoctor={vi.fn()}
        />
      );

      const input = await screen.findByPlaceholderText(/Ask your local agent/i);
      const sendBtn = screen.getByLabelText("Send message");
      expect(sendBtn).toBeDisabled();

      const pastedFile = new File(["pngbytes"], "chart.png", { type: "image/png" });
      fireEvent.paste(input, {
        clipboardData: {
          items: [{ kind: "file", type: "image/png", getAsFile: () => pastedFile }],
          files: [pastedFile],
        },
      });

      expect(await screen.findByText("chart.png")).toBeInTheDocument();
      await waitFor(() => expect(sendBtn).not.toBeDisabled());
      fireEvent.click(sendBtn);

      await waitFor(() => expect(mockRunLocalAgent).toHaveBeenCalledTimes(1));
      expect(sentRequest.attachments[0].dataUrl).toBe("data:image/png;base64,FULLRESDATA");

      await waitFor(() => expect(onApplyActions).toHaveBeenCalledTimes(1));
      const applied = onApplyActions.mock.calls[0][0];
      expect(applied[0].type).toBe("attach_image_to_slide");
      expect(applied[0].params.url).toBe("data:image/png;base64,FULLRESDATA");

      const saved = JSON.parse(
        localStorage.getItem("slideos_local_agent_chats_deck-images") || "[]"
      );
      expect(saved[0].turns[0].attachments[0].dataUrl).toBeUndefined();
      expect(saved[0].turns[0].attachments[0].thumbDataUrl).toBe(
        "data:image/jpeg;base64,THUMBDATA"
      );
    } finally {
      createSpy.mockRestore();
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
      globalThis.Image = origImage;
    }
  });
});
