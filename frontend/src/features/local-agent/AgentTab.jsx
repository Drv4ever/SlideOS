import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ImagePlus, Loader2, Settings2, Stethoscope } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/tooltip";
import {
  MAX_CHAT_IMAGES,
  extractFilesFromDrop,
  processImageFiles,
} from "../../utils/imageAttachment";
import { toast } from "sonner";
import { usableAgents, useEnabledAgents } from "./enabledAgents";
import { listLocalAgents } from "./localAgentClient";
import { currentChat, useLocalAgentStore } from "./localAgentStore";
import { AgentComposer } from "./AgentComposer";
import { AgentHistory } from "./AgentHistory";
import { AgentSettingsDialog } from "./AgentSettingsDialog";
import { TurnReply, TurnRequest } from "./AgentTurn";
import { AgentOnboarding, AgentWelcome } from "./AgentWelcome";

/**
 * Full Underleaf-parity local-agent Copilot tab adapted to SlideOS presentations.
 */
export function AgentTab({
  sessionId,
  slides = [],
  activeIndex = 0,
  selectedBlock = null,
  initialThreads = null,
  onThreadsChange = null,
  onOpenPitchDoctor,
}) {
  const {
    agent,
    models,
    efforts,
    turns,
    chatId,
    chats,
    queue,
    queuePaused,
    running,
    focusRequest,
    setAgent,
    setModel,
    setEffort,
    send,
    stop,
    reset,
    editQueued,
    removeQueued,
    resumeQueue,
    openSession,
    hydrateThreads,
    openChat,
    deleteChat,
  } = useLocalAgentStore();

  const state = useLocalAgentStore();
  const activeChatMeta = currentChat(state);
  const off = useEnabledAgents((s) => s.off);

  const [agents, setAgents] = useState(undefined);
  const [discoveryMeta, setDiscoveryMeta] = useState({
    enabled: true,
    viaBridge: false,
    needsBridge: false,
    backendOffline: false,
    error: null,
    bridge: null,
  });
  const [scanning, setScanning] = useState(true);
  const [draft, setDraft] = useState("");
  const [includeSelection, setIncludeSelection] = useState(true);
  const [scope, setScope] = useState("all");
  const [scopeRange, setScopeRange] = useState("1-3");
  const [customInstructions, setCustomInstructions] = useState("");
  const [pendingAttachments, setPendingAttachments] = useState([]);
  const [isProcessingImages, setIsProcessingImages] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const scrollRef = useRef(null);
  const composerRef = useRef(null);

  const fetchAgents = useCallback(async (force = false, signal) => {
    setScanning(true);
    try {
      const result = await listLocalAgents(signal, { force });
      if (signal?.aborted) return;
      setAgents(result?.agents || []);
      setDiscoveryMeta({
        enabled: Boolean(result?.enabled),
        viaBridge: Boolean(result?.viaBridge),
        needsBridge: Boolean(result?.needsBridge),
        backendOffline: Boolean(result?.backendOffline),
        error: result?.error || null,
        bridge: result?.bridge || null,
      });
    } catch (err) {
      if (!signal?.aborted) {
        setAgents([]);
        setDiscoveryMeta((prev) => ({
          ...prev,
          enabled: false,
          error: err instanceof Error ? err.message : "Failed to detect local assistants.",
        }));
      }
    } finally {
      if (!signal?.aborted) {
        setScanning(false);
      }
    }
  }, []);

  const handleRefreshAgents = useCallback(
    (force = true) => fetchAgents(force),
    [fetchAgents]
  );

  const sharedDiscovery = useMemo(
    () => ({
      agents,
      meta: discoveryMeta,
      loading: scanning,
      onRefresh: handleRefreshAgents,
    }),
    [agents, discoveryMeta, scanning, handleRefreshAgents]
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchAgents(false, controller.signal);
    return () => controller.abort();
  }, [fetchAgents]);

  useEffect(() => {
    openSession(sessionId, initialThreads, onThreadsChange);
  }, [sessionId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (Array.isArray(initialThreads) && initialThreads.length > 0) {
      hydrateThreads(sessionId, initialThreads, onThreadsChange);
    }
  }, [sessionId, initialThreads, onThreadsChange, hydrateThreads]);

  const usable = useMemo(() => usableAgents(agents, off), [agents, off]);
  const selectedAgent = usable.find((a) => a.id === agent)?.id || usable[0]?.id || agent;

  useEffect(() => {
    if (usable.length > 0 && !usable.some((a) => a.id === agent)) {
      setAgent(usable[0].id);
    }
  }, [usable, agent, setAgent]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [turns, running]);

  const activeSlide = slides[activeIndex] || {};
  const selectionInfo = useMemo(() => {
    if (!selectedBlock) return null;
    const bullets = Array.isArray(activeSlide.content) ? activeSlide.content : [];
    const text =
      selectedBlock.role === "heading"
        ? activeSlide.heading || ""
        : typeof selectedBlock.index === "number"
          ? bullets[selectedBlock.index] || ""
          : "";
    if (!text) return null;
    return {
      slideIndex: activeIndex,
      blockRole: selectedBlock.role,
      blockIndex: selectedBlock.index,
      text: String(text),
      preview: `Slide ${activeIndex + 1} ${selectedBlock.role}: ${String(text).slice(0, 50)}`,
    };
  }, [selectedBlock, activeSlide, activeIndex]);

  const addAttachedFiles = useCallback(
    async (files) => {
      if (!files?.length) return;
      setIsProcessingImages(true);
      try {
        const { added = [], skippedReasons = [] } = await processImageFiles(
          files,
          pendingAttachments.length
        );
        if (added.length > 0) {
          setPendingAttachments((prev) => [...prev, ...added].slice(0, MAX_CHAT_IMAGES));
        }
        skippedReasons.forEach((msg) => toast.error(msg));
      } finally {
        setIsProcessingImages(false);
      }
    },
    [pendingAttachments.length]
  );

  const handleSend = (overridePrompt) => {
    const promptToSend = (typeof overridePrompt === "string" ? overridePrompt : draft).trim();
    const attachmentsToSend = typeof overridePrompt === "string" ? [] : pendingAttachments;
    if (!promptToSend && attachmentsToSend.length === 0) return;

    const finalPrompt = promptToSend || "Examine the attached image(s) and update the presentation.";
    if (typeof overridePrompt !== "string") {
      setDraft("");
      setPendingAttachments([]);
    }

    const selection =
      includeSelection && selectionInfo
        ? {
            slideIndex: selectionInfo.slideIndex,
            text: selectionInfo.text,
            blockRole: selectionInfo.blockRole,
            ...(typeof selectionInfo.blockIndex === "number"
              ? { blockIndex: selectionInfo.blockIndex }
              : {}),
          }
        : undefined;

    void send({
      sessionId,
      prompt: finalPrompt,
      selection,
      attachments: attachmentsToSend,
      chatOptions: {
        scope,
        ...(scope === "range" ? { scopeRange } : {}),
        ...(customInstructions.trim() ? { customInstructions: customInstructions.trim() } : {}),
      },
    });
  };

  const hasUsable = usable.length > 0;
  const activeTurn = turns.find((t) => t.status === "running") || null;

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDraggingOver) setIsDraggingOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setIsDraggingOver(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingOver(false);
        const { images } = extractFilesFromDrop(e.dataTransfer);
        if (images.length > 0) void addAttachedFiles(images);
      }}
      className="relative flex h-full flex-col overflow-hidden"
    >
      {isDraggingOver && (
        <div className="absolute inset-0 z-50 bg-zinc-950/85 backdrop-blur-sm border-2 border-dashed border-orange-500 flex flex-col items-center justify-center gap-2 pointer-events-none">
          <div className="w-11 h-11 rounded-2xl bg-orange-500/20 text-orange-400 flex items-center justify-center">
            <ImagePlus className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-white">Drop image to attach</p>
          <p className="text-[11px] text-zinc-400">Up to {MAX_CHAT_IMAGES} images per message</p>
        </div>
      )}

      {/* Compact Top Bar */}
      <div className="shrink-0 px-3.5 py-2.5 border-b border-zinc-800/80 bg-zinc-900/40 flex items-center justify-between gap-2 pr-10">
        <AgentHistory
          chatId={chatId}
          currentTitle={activeChatMeta?.title || "Current Chat"}
          hasTurns={turns.length > 0}
          chats={chats}
          running={running}
          onSelectChat={openChat}
          onNewChat={reset}
          onDeleteChat={deleteChat}
        />

        <div className="flex items-center gap-1 shrink-0">
          <span className="hidden sm:inline-block text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 border border-zinc-700">
            Slide {activeIndex + 1}/{Math.max(1, slides.length)}
          </span>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Local agent settings"
                onClick={() => setSettingsOpen(true)}
                className="h-7 w-7 text-zinc-400 hover:text-white hover:bg-zinc-800"
              >
                <Settings2 className="w-3.5 h-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Local Assistants &amp; Bridge</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Pitch Doctor"
                onClick={onOpenPitchDoctor}
                className="h-7 w-7 text-emerald-400 hover:text-emerald-300 hover:bg-emerald-950/40"
              >
                <Stethoscope className="w-3.5 h-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Deck Auditor &amp; Pitch Doctor</TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Main Scroll Viewport */}
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-4 scroll-smooth"
        style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(255,255,255,0.22) transparent" }}
      >
        {turns.length === 0 ? (
          agents === undefined ? (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-col items-center justify-center min-h-full py-8 gap-2.5 text-center"
            >
              <Loader2 className="w-5 h-5 animate-spin text-orange-400" />
              <div className="space-y-1">
                <p className="text-xs font-medium text-white">Scanning for local AI assistants…</p>
                <p className="text-[11px] text-zinc-400">
                  Checking Claude, Codex, Antigravity, and OpenCode on your computer
                </p>
              </div>
            </div>
          ) : !hasUsable ? (
            <AgentOnboarding discovery={sharedDiscovery} onReady={handleRefreshAgents} />
          ) : (
            <AgentWelcome
              hasSelection={Boolean(selectionInfo)}
              onPick={(starter) => handleSend(starter)}
            />
          )
        ) : (
          turns.map((turn) => (
            <div key={turn.id} className="space-y-2.5">
              <TurnRequest turn={turn} />
              <TurnReply turn={turn} />
            </div>
          ))
        )}
      </div>

      <AgentComposer
        draft={draft}
        onDraftChange={setDraft}
        agents={agents || []}
        agent={selectedAgent}
        model={models[selectedAgent] || "default"}
        effort={efforts[selectedAgent] || "default"}
        available={hasUsable}
        running={running}
        activeTurn={activeTurn}
        hasTurns={turns.length > 0}
        queue={queue}
        queuePaused={queuePaused}
        selectionPreview={selectionInfo?.preview || null}
        includeSelection={includeSelection}
        onIncludeSelectionChange={setIncludeSelection}
        pendingAttachments={pendingAttachments}
        isProcessingImages={isProcessingImages}
        onAddFiles={addAttachedFiles}
        onRemoveAttachment={(id) =>
          setPendingAttachments((prev) => prev.filter((a) => a.id !== id))
        }
        scope={scope}
        onScopeChange={setScope}
        scopeRange={scopeRange}
        onScopeRangeChange={setScopeRange}
        customInstructions={customInstructions}
        onCustomInstructionsChange={setCustomInstructions}
        focusRequest={focusRequest}
        composerRef={composerRef}
        onPickAgent={(pickedId, pickedModelId) => {
          setAgent(pickedId);
          setModel(pickedModelId);
        }}
        onEffortChange={setEffort}
        onSend={() => handleSend()}
        onStop={stop}
        onEditQueued={editQueued}
        onRemoveQueued={removeQueued}
        onResumeQueue={resumeQueue}
      />

      <AgentSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        discovery={sharedDiscovery}
        onAgentsChanged={handleRefreshAgents}
      />
    </div>
  );
}
