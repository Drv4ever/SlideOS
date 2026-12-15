import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const mockSendStream = vi.fn();

vi.mock("../../services/agentService", () => ({
  sendAgentMessageStream: (...args) => mockSendStream(...args),
}));

import SlideAgentSidebar from "../../components/agent/SlideAgentSidebar";

describe("SlideAgentSidebar full chat controls", () => {
  const defaultSlides = [
    { id: "s1", heading: "Intro", layout: "title-slide", content: ["Subtitle"] },
    { id: "s2", heading: "Traction", layout: "content-only", content: ["10x growth"] },
  ];

  beforeEach(() => {
    localStorage.clear();
    mockSendStream.mockReset();
  });

  it("renders active engine pill, thread controls, and Stop button while streaming", async () => {
    let capturedSignal;
    mockSendStream.mockImplementation(({ signal }) => {
      capturedSignal = signal;
      return new Promise((_, reject) => {
        signal.addEventListener("abort", () => {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        });
      });
    });

    render(
      <SlideAgentSidebar
        open={true}
        onOpenChange={vi.fn()}
        slides={defaultSlides}
        activeIndex={0}
        theme={{ primary: "#3b82f6" }}
        presentationTitle="Pitch Deck"
        presentationId="deck-123"
        onApplyActions={vi.fn()}
        onOpenPitchDoctor={vi.fn()}
        onOpenSettings={vi.fn()}
      />
    );

    expect(screen.getByLabelText("Active AI engine")).toHaveTextContent("Groq Free");

    const input = screen.getByPlaceholderText(/Tell Copilot/i);
    fireEvent.change(input, { target: { value: "Audit my slides" } });
    fireEvent.click(screen.getByLabelText("Send message"));

    const stopBtn = await screen.findByLabelText("Stop generation");
    expect(capturedSignal.aborted).toBe(false);

    fireEvent.click(stopBtn);
    await waitFor(() => {
      expect(capturedSignal.aborted).toBe(true);
    });
  });

  it("supports Approve First mode with action preview apply and multi-thread switching", async () => {
    const onApplyActions = vi.fn();

    mockSendStream.mockImplementation(async ({ onChunk, onDone }) => {
      onChunk("Proposed layout update ready.");
      const payload = {
        reply: "Proposed layout update ready.",
        actions: [],
        pendingActions: [{ type: "change_layout", params: { slideIndex: 1, layout: "stat-grid" } }],
      };
      onDone?.(payload);
      return payload;
    });

    render(
      <SlideAgentSidebar
        open={true}
        onOpenChange={vi.fn()}
        slides={defaultSlides}
        activeIndex={1}
        theme={{}}
        presentationTitle="Pitch Deck"
        presentationId="deck-review"
        onApplyActions={onApplyActions}
        onOpenPitchDoctor={vi.fn()}
        onOpenSettings={vi.fn()}
      />
    );

    // Switch to Approve First mode
    fireEvent.click(screen.getByText("Approve First"));

    const input = screen.getByPlaceholderText(/Tell Copilot/i);
    fireEvent.change(input, { target: { value: "Switch slide 2 to stat-grid" } });
    fireEvent.click(screen.getByLabelText("Send message"));

    const applyBtn = await screen.findByText(/Apply \(1\)/i);
    expect(onApplyActions).not.toHaveBeenCalled();

    fireEvent.click(applyBtn);
    expect(onApplyActions).toHaveBeenCalledWith([
      { type: "change_layout", params: { slideIndex: 1, layout: "stat-grid" } },
    ]);

    // Create a new thread and verify thread switcher updates
    fireEvent.click(screen.getByLabelText("New chat"));
    const select = screen.getByLabelText("Chat thread");
    expect(select.options.length).toBe(2);
  });

  it("supports pasting & dropping images, image-only send, storage stripping, and resolving attach_image_to_slide", async () => {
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

    let sentMessages = null;
    mockSendStream.mockImplementation(async ({ messages, onDone }) => {
      sentMessages = messages;
      const lastAttachments = messages[messages.length - 1]?.attachments || [];
      const payload = {
        reply: "Placed your image on slide 2.",
        actions: [
          {
            type: "attach_image_to_slide",
            params: {
              slideIndex: 1,
              attachmentId: lastAttachments[0]?.id,
              alt: "chart.png",
              layout: "bullets-image",
            },
          },
        ],
        pendingActions: [],
      };
      onDone?.(payload);
      return payload;
    });

    try {
      render(
        <SlideAgentSidebar
          open={true}
          onOpenChange={vi.fn()}
          slides={defaultSlides}
          activeIndex={1}
          theme={{}}
          presentationTitle="Pitch Deck"
          presentationId="deck-images"
          onApplyActions={onApplyActions}
          onOpenPitchDoctor={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      );

      const input = screen.getByPlaceholderText(/Tell Copilot/i);
      const sendBtn = screen.getByLabelText("Send message");
      expect(sendBtn).toBeDisabled();

      // Paste an image into the composer textarea
      const pastedFile = new File(["pngbytes"], "chart.png", { type: "image/png" });
      fireEvent.paste(input, {
        clipboardData: {
          items: [{ kind: "file", type: "image/png", getAsFile: () => pastedFile }],
          files: [pastedFile],
        },
      });

      // Preview chip renders and Send button enables even with empty text
      expect(await screen.findByText("chart.png")).toBeInTheDocument();
      await waitFor(() => expect(sendBtn).not.toBeDisabled());

      fireEvent.click(sendBtn);

      await waitFor(() => expect(mockSendStream).toHaveBeenCalledTimes(1));
      expect(sentMessages[sentMessages.length - 1].attachments).toHaveLength(1);
      expect(sentMessages[sentMessages.length - 1].attachments[0].dataUrl).toBe(
        "data:image/png;base64,FULLRESDATA"
      );

      // Verify attach_image_to_slide was enriched with full dataUrl from client cache
      await waitFor(() => expect(onApplyActions).toHaveBeenCalledTimes(1));
      const applied = onApplyActions.mock.calls[0][0];
      expect(applied[0].type).toBe("attach_image_to_slide");
      expect(applied[0].params.url).toBe("data:image/png;base64,FULLRESDATA");

      // Verify persisted localStorage strips heavy dataUrl while retaining thumbDataUrl
      const saved = JSON.parse(localStorage.getItem("slideos_copilot_threads_deck-images") || "[]");
      const savedUserMsg = saved[0].messages.find((m) => m.role === "user");
      expect(savedUserMsg.attachments[0].dataUrl).toBeUndefined();
      expect(savedUserMsg.attachments[0].thumbDataUrl).toBe("data:image/jpeg;base64,THUMBDATA");
    } finally {
      createSpy.mockRestore();
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
      globalThis.Image = origImage;
    }
  });
});
