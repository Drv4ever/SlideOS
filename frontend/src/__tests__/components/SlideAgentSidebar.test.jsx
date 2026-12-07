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
});
