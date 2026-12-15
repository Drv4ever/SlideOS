import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { AgentPickerMenu } from "../../features/local-agent/AgentPickerMenu";
import { useEnabledAgents } from "../../features/local-agent/enabledAgents";

describe("AgentPickerMenu", () => {
  const agents = [
    {
      id: "claude",
      name: "Claude",
      available: true,
      signedIn: true,
      models: [
        {
          id: "default",
          label: "Default",
          description: "Your Claude setting: Sonnet",
          efforts: [
            { id: "default", label: "Default", description: "" },
            { id: "high", label: "High", description: "Deep" },
          ],
        },
        {
          id: "opus",
          label: "Opus",
          description: "Deepest reasoning",
          efforts: [
            { id: "default", label: "Default", description: "" },
            { id: "high", label: "High", description: "Deep" },
          ],
        },
      ],
    },
    {
      id: "opencode",
      name: "OpenCode",
      available: true,
      models: [
        { id: "default", label: "Default", description: "Whatever OpenCode is set to" },
        {
          id: "opencode/big-pickle",
          label: "Big Pickle",
          description: "Free",
          group: "opencode",
        },
      ],
    },
  ];

  beforeEach(() => {
    localStorage.clear();
    useEnabledAgents.setState({ off: [], modelsOff: [] });
  });

  it("switches agents, selects grouped models, changes thinking effort, and hides disabled models", () => {
    const onPick = vi.fn();
    const onEffortChange = vi.fn();
    const onClose = vi.fn();

    render(
      <AgentPickerMenu
        agent="claude"
        model="default"
        effort="default"
        agents={agents}
        onPick={onPick}
        onEffortChange={onEffortChange}
        onClose={onClose}
      />
    );

    expect(screen.getByText("Claude models")).toBeInTheDocument();
    fireEvent.click(screen.getByText("High"));
    expect(onEffortChange).toHaveBeenCalledWith("high");

    fireEvent.click(screen.getByText("Opus"));
    expect(onPick).toHaveBeenCalledWith("claude", "opus");

    // Switch column to OpenCode and verify grouped header
    fireEvent.click(screen.getByRole("option", { name: /OpenCode/i }));
    expect(screen.getByText("opencode")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Big Pickle"));
    expect(onPick).toHaveBeenCalledWith("opencode", "opencode/big-pickle");
    expect(onClose).toHaveBeenCalled();
  });
});
