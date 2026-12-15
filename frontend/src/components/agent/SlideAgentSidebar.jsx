import React, { useEffect, useRef } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "../ui/sheet";
import { AgentTab } from "../../features/local-agent/AgentTab";
import {
  createPresentationBridge,
  setSlideBridge,
} from "../../features/local-agent/slideBridge";

export default function SlideAgentSidebar({
  open,
  onOpenChange,
  slides = [],
  activeIndex = 0,
  theme = {},
  presentationTitle = "Untitled Presentation",
  presentationId = null,
  slideNotes = [],
  selectedBlock = null,
  initialThreads = null,
  onThreadsChange = null,
  onApplyActions,
  onApplyUndoOps = null,
  onJumpToSlide = null,
  onOpenPitchDoctor,
}) {
  const latestRef = useRef({
    slides,
    activeIndex,
    theme,
    presentationTitle,
    slideNotes,
    selectedBlock,
    onApplyActions,
    onApplyUndoOps,
    onJumpToSlide,
  });

  latestRef.current = {
    slides,
    activeIndex,
    theme,
    presentationTitle,
    slideNotes,
    selectedBlock,
    onApplyActions,
    onApplyUndoOps,
    onJumpToSlide,
  };

  useEffect(() => {
    const bridge = createPresentationBridge({
      getState: () => ({
        slides: latestRef.current.slides,
        activeIndex: latestRef.current.activeIndex,
        theme: latestRef.current.theme,
        title: latestRef.current.presentationTitle,
        slideNotes: latestRef.current.slideNotes,
        selection: latestRef.current.selectedBlock,
      }),
      applyOps: (ops) => {
        latestRef.current.onApplyActions?.(ops, { quiet: true });
      },
      applyUndoOps: (undoOps) => {
        latestRef.current.onApplyUndoOps?.(undoOps);
      },
      jumpToSlide: (slideId) => {
        latestRef.current.onJumpToSlide?.(slideId);
      },
    });
    setSlideBridge(bridge);
    return () => setSlideBridge(undefined);
  }, []);

  const sessionId = presentationId || "draft";

  return (
    <Sheet open={open} onOpenChange={onOpenChange} modal={false}>
      <SheetContent
        side="right"
        hideOverlay={true}
        className="w-full sm:max-w-md p-0 flex flex-col h-screen max-h-screen fixed inset-y-0 right-0 z-50 bg-zinc-950/95 text-zinc-100 border-l border-zinc-800 shadow-2xl backdrop-blur-xl gap-0 overflow-hidden"
      >
        <SheetTitle className="sr-only">SlideOS Copilot</SheetTitle>
        <SheetDescription className="sr-only">
          Local AI assistant powered by Claude, Codex, Antigravity, or OpenCode
        </SheetDescription>

        <AgentTab
          sessionId={sessionId}
          slides={slides}
          activeIndex={activeIndex}
          selectedBlock={selectedBlock}
          initialThreads={initialThreads}
          onThreadsChange={onThreadsChange}
          onOpenPitchDoctor={onOpenPitchDoctor}
        />
      </SheetContent>
    </Sheet>
  );
}
