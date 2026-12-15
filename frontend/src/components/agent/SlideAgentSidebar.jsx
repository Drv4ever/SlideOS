import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from "../ui/sheet";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "../ui/tooltip";
import {
  Bot,
  Send,
  Square,
  Loader2,
  CheckCircle2,
  Zap,
  Stethoscope,
  Clock,
  LayoutGrid,
  FileText,
  Settings2,
  Cpu,
  SlidersHorizontal,
  Plus,
  Trash2,
  RotateCcw,
  Pencil,
  Copy,
  ChevronDown,
  ChevronRight,
  Image as ImageIcon,
  ImagePlus,
  X,
  Wand2,
} from "lucide-react";
import { sendAgentMessageStream } from "../../services/agentService";
import { formatActiveEngineLabel } from "../../services/providerService";
import {
  MAX_CHAT_IMAGES,
  extractImagesFromClipboard,
  extractFilesFromDrop,
  processImageFiles,
  stripHeavyImagePayloads,
} from "../../utils/imageAttachment";
import CopilotActionPreview from "./CopilotActionPreview";
import { toast } from "sonner";

const WELCOME_MESSAGE = {
  id: "msg-welcome",
  role: "assistant",
  content:
    "Hi! I'm your **SlideOS Copilot**. I can inspect your whole deck, switch layouts, rewrite slides, refresh visuals, re-theme colors/fonts, or run a deep multi-step audit.",
  actions: [],
  trace: [],
};

function createThread(title = "New Chat") {
  return {
    id: `thread-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    updatedAt: new Date().toISOString(),
    messages: [{ ...WELCOME_MESSAGE, id: `msg-welcome-${Date.now()}` }],
  };
}

function threadStorageKey(presentationId) {
  return `slideos_copilot_threads_${presentationId || "draft"}`;
}

function loadStoredThreads(presentationId, initialThreads) {
  if (Array.isArray(initialThreads) && initialThreads.length > 0) {
    return initialThreads;
  }
  try {
    const raw = localStorage.getItem(threadStorageKey(presentationId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return [createThread("Main Chat")];
}

function renderInlineFormatting(text) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="italic text-zinc-100">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 rounded bg-zinc-800 text-orange-300 font-mono text-[11px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function FormattedMessage({ content, streaming }) {
  const lines = (content || "").split(/\r?\n/);

  return (
    <div className="space-y-1.5 leading-relaxed">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;

        if (/^[-*•]\s+/.test(trimmed)) {
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-orange-400 shrink-0" />
              <span>{renderInlineFormatting(trimmed.replace(/^[-*•]\s+/, ""))}</span>
            </div>
          );
        }

        const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={i} className="flex items-start gap-1.5 pl-1">
              <span className="text-orange-400 font-semibold shrink-0">{numMatch[1]}</span>
              <span>{renderInlineFormatting(numMatch[2])}</span>
            </div>
          );
        }

        return <p key={i}>{renderInlineFormatting(trimmed)}</p>;
      })}
      {streaming && (
        <span className="inline-block w-1.5 h-3.5 ml-0.5 align-middle bg-orange-400 animate-pulse rounded-sm" />
      )}
    </div>
  );
}

function TraceAccordion({ trace = [] }) {
  const [expanded, setExpanded] = useState(false);
  if (!Array.isArray(trace) || trace.length === 0) return null;

  return (
    <div className="mb-2 rounded-lg bg-zinc-950/70 border border-zinc-800/80 overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between px-2.5 py-1.5 text-[10px] font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer"
      >
        <span className="flex items-center gap-1">
          {expanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          Reasoning & Tool Steps ({trace.length})
        </span>
      </button>
      {expanded && (
        <div className="px-2.5 pb-2 space-y-1 border-t border-zinc-800/70 pt-1.5 text-[10px] text-zinc-400">
          {trace.map((item, i) => (
            <div key={i} className="leading-snug">
              {item.kind === "thought" ? (
                <span className="text-amber-300/90">Thought: {item.text}</span>
              ) : (
                <span>
                  <strong className="text-zinc-300">{item.actionType}</strong>:{" "}
                  {item.observation || "Running..."}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function SlideAgentSidebar({
  open,
  onOpenChange,
  slides,
  activeIndex,
  theme,
  presentationTitle,
  presentationId = null,
  initialThreads = null,
  onThreadsChange = null,
  onApplyActions,
  onOpenPitchDoctor,
  onOpenSettings,
}) {
  const [threads, setThreads] = useState(() =>
    loadStoredThreads(presentationId, initialThreads)
  );
  const [activeThreadId, setActiveThreadId] = useState(() => {
    const initial = loadStoredThreads(presentationId, initialThreads);
    return initial[0]?.id;
  });
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusLabel, setStatusLabel] = useState("");
  const [executionMode, setExecutionMode] = useState("auto"); // 'auto' | 'review'
  const [scope, setScope] = useState("all"); // 'active' | 'all' | 'range'
  const [scopeRange, setScopeRange] = useState("1-3");
  const [temperature, setTemperature] = useState(0.3);
  const [customInstructions, setCustomInstructions] = useState("");
  const [showTuning, setShowTuning] = useState(false);
  const [editingMsgIndex, setEditingMsgIndex] = useState(null);
  const [editingText, setEditingText] = useState("");
  const [activeEngine, setActiveEngine] = useState(() => formatActiveEngineLabel());
  const [pendingAttachments, setPendingAttachments] = useState([]);
  const [isProcessingImages, setIsProcessingImages] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const messagesContainerRef = useRef(null);
  const textareaRef = useRef(null);
  const imageInputRef = useRef(null);
  const attachmentCacheRef = useRef(new Map());
  const abortRef = useRef(null);
  const pendingSyncRef = useRef(false);

  const compactThreadsForStorage = useCallback((rawThreads = []) => {
    const sanitizeActionList = (list) =>
      Array.isArray(list)
        ? list.map((act) =>
            act?.type === "attach_image_to_slide" && act?.params?.url
              ? {
                  ...act,
                  params: {
                    ...act.params,
                    url: act.params.thumb || undefined,
                  },
                }
              : act
          )
        : list;

    return rawThreads.map((t) => ({
      ...t,
      messages: (t.messages || [])
        .map((m) => ({
          ...m,
          streaming: false,
          ...(Array.isArray(m.attachments)
            ? { attachments: stripHeavyImagePayloads(m.attachments) }
            : {}),
          ...(m.actions ? { actions: sanitizeActionList(m.actions) } : {}),
          ...(m.pendingActions
            ? { pendingActions: sanitizeActionList(m.pendingActions) }
            : {}),
        }))
        .slice(-50),
    }));
  }, []);

  const addAttachedFiles = useCallback(
    async (files) => {
      if (!files || files.length === 0) return;
      setIsProcessingImages(true);
      try {
        const { added = [], skippedReasons = [] } = await processImageFiles(
          files,
          pendingAttachments.length
        );
        if (added.length > 0) {
          added.forEach((item) => {
            attachmentCacheRef.current.set(item.id, item);
          });
          setPendingAttachments((prev) =>
            [...prev, ...added].slice(0, MAX_CHAT_IMAGES)
          );
        }
        skippedReasons.forEach((msg) => toast.error(msg));
      } finally {
        setIsProcessingImages(false);
      }
    },
    [pendingAttachments.length]
  );

  const removePendingAttachment = useCallback((id) => {
    setPendingAttachments((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const resolveAttachmentActions = useCallback((actions = [], historyList = []) => {
    if (!Array.isArray(actions) || actions.length === 0) return [];
    return actions.map((act) => {
      if (act?.type !== "attach_image_to_slide" || !act?.params?.attachmentId) {
        return act;
      }
      const targetId = act.params.attachmentId;
      let resolved = attachmentCacheRef.current.get(targetId);
      if (!resolved && Array.isArray(historyList)) {
        for (let i = historyList.length - 1; i >= 0; i -= 1) {
          const found = historyList[i]?.attachments?.find((a) => a.id === targetId);
          if (found) {
            resolved = found;
            break;
          }
        }
      }
      const url = resolved?.dataUrl || resolved?.thumbDataUrl || act.params.url;
      const thumb = resolved?.thumbDataUrl || url;
      if (!url) return act;
      return {
        ...act,
        params: {
          ...act.params,
          url,
          thumb,
          alt: act.params.alt || resolved?.name || "Attached visual",
        },
      };
    });
  }, []);

  // Sync active engine badge whenever settings change
  useEffect(() => {
    const onModelChanged = () => setActiveEngine(formatActiveEngineLabel());
    window.addEventListener("slideos-model-config-changed", onModelChanged);
    return () => window.removeEventListener("slideos-model-config-changed", onModelChanged);
  }, []);

  // Hydrate threads when initialThreads arrives asynchronously for a saved presentation
  useEffect(() => {
    if (Array.isArray(initialThreads) && initialThreads.length > 0) {
      setThreads(initialThreads);
      setActiveThreadId((prev) =>
        initialThreads.some((t) => t.id === prev) ? prev : initialThreads[0].id
      );
    }
  }, [initialThreads]);

  const syncThreadsOut = useCallback(
    (nextThreads) => {
      onThreadsChange?.(compactThreadsForStorage(nextThreads));
    },
    [onThreadsChange, compactThreadsForStorage]
  );

  // Persist threads locally + notify parent outside state updater callbacks
  useEffect(() => {
    const compact = compactThreadsForStorage(threads);
    try {
      localStorage.setItem(threadStorageKey(presentationId), JSON.stringify(compact));
    } catch {
      // Ignore storage quota errors
    }
    if (pendingSyncRef.current) {
      pendingSyncRef.current = false;
      onThreadsChange?.(compact);
    }
  }, [threads, presentationId, onThreadsChange, compactThreadsForStorage]);

  const activeThread =
    threads.find((t) => t.id === activeThreadId) || threads[0] || createThread("Main Chat");
  const messages = activeThread.messages || [];

  const updateActiveMessages = useCallback(
    (updater, { persist = false } = {}) => {
      if (persist) {
        pendingSyncRef.current = true;
      }
      setThreads((prev) =>
        prev.map((t) => {
          if (t.id !== activeThread.id) return t;
          const nextMessages = typeof updater === "function" ? updater(t.messages || []) : updater;
          const firstUser = nextMessages.find((m) => m.role === "user")?.content;
          return {
            ...t,
            title:
              t.title === "New Chat" && firstUser
                ? firstUser.slice(0, 32)
                : t.title,
            updatedAt: new Date().toISOString(),
            messages: nextMessages,
          };
        })
      );
    },
    [activeThread.id]
  );

  const activeSlide = slides[activeIndex] || {};
  const activeLayout = activeSlide.layout || activeSlide.layoutPattern || "content-only";

  useEffect(() => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const executePromptHistory = async (historyMessages) => {
    if (loading) return;

    setLoading(true);
    setStatusLabel("Connecting to Copilot...");
    const controller = new AbortController();
    abortRef.current = controller;

    const assistantId = `msg-assistant-${Date.now()}`;
    let assistantAdded = false;

    const ensureAssistantBubble = (prev) => {
      if (assistantAdded) return prev;
      assistantAdded = true;
      return [
        ...prev,
        {
          id: assistantId,
          role: "assistant",
          content: "",
          actions: [],
          pendingActions: [],
          trace: [],
          streaming: true,
        },
      ];
    };

    const patchAssistant = (patchFn) => {
      updateActiveMessages((prev) => {
        const base = ensureAssistantBubble(prev);
        return base.map((m) => (m.id === assistantId ? patchFn(m) : m));
      });
    };

    try {
      const outboundMessages = historyMessages.map((m) => ({
        role: m.role,
        content: m.content,
        ...(Array.isArray(m.attachments) && m.attachments.length > 0
          ? {
              attachments: m.attachments.map((att) => ({
                ...att,
                dataUrl:
                  att.dataUrl ||
                  attachmentCacheRef.current.get(att.id)?.dataUrl ||
                  att.thumbDataUrl,
              })),
            }
          : {}),
      }));

      const response = await sendAgentMessageStream({
        messages: outboundMessages,
        deck: {
          title: presentationTitle,
          slides,
          theme,
        },
        activeIndex,
        signal: controller.signal,
        chatOptions: {
          scope,
          scopeRange,
          executionMode,
          temperature,
          customInstructions,
        },
        onStatus: (st) => {
          if (st.state === "thinking") {
            setStatusLabel(`Thinking${st.step ? ` (Step ${st.step}/${st.maxSteps || 5})` : ""}...`);
          } else if (st.state === "executing_tools") {
            setStatusLabel("Running deck tools...");
          } else if (st.state === "streaming_reply") {
            setStatusLabel("Writing reply...");
          }
        },
        onThought: (ev) => {
          if (!ev?.thought) return;
          patchAssistant((m) => ({
            ...m,
            trace: [...(m.trace || []), { kind: "thought", text: ev.thought }],
          }));
        },
        onToolResult: (ev) => {
          patchAssistant((m) => ({
            ...m,
            trace: [
              ...(m.trace || []),
              {
                kind: "tool",
                actionType: ev.actionType,
                observation: ev.observation,
              },
            ],
          }));
        },
        onChunk: (delta) => {
          patchAssistant((m) => ({
            ...m,
            content: (m.content || "") + delta,
            streaming: true,
          }));
        },
      });

      const finalReply = response?.reply || "Done!";
      const appliedActions = resolveAttachmentActions(
        Array.isArray(response?.actions) ? response.actions : [],
        historyMessages
      );
      const pendingActions = resolveAttachmentActions(
        Array.isArray(response?.pendingActions) ? response.pendingActions : [],
        historyMessages
      );

      updateActiveMessages(
        (prev) => {
          const base = ensureAssistantBubble(prev);
          return base.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: finalReply,
                  actions: appliedActions,
                  pendingActions,
                  provider: response?.provider,
                  model: response?.model,
                  durationMs: response?.durationMs,
                  streaming: false,
                }
              : m
          );
        },
        { persist: true }
      );

      if (appliedActions.length > 0) {
        onApplyActions(appliedActions);
      }
    } catch (err) {
      if (err.name === "AbortError") {
        updateActiveMessages(
          (prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    content: m.content || "_Generation stopped by user._",
                    streaming: false,
                  }
                : m
            ),
          { persist: true }
        );
        toast.info("Copilot stopped");
      } else {
        toast.error(err.message || "Copilot encountered an error");
        updateActiveMessages(
          (prev) => {
            const cleaned = assistantAdded
              ? prev.filter((m) => m.id !== assistantId)
              : prev;
            return [
              ...cleaned,
              {
                id: `msg-err-${Date.now()}`,
                role: "assistant",
                content: err.message || "Sorry, I ran into an error processing that request.",
                actions: [],
                trace: [],
                streaming: false,
              },
            ];
          },
          { persist: true }
        );
      }
    } finally {
      abortRef.current = null;
      setLoading(false);
      setStatusLabel("");
      setTimeout(() => textareaRef.current?.focus(), 50);
    }
  };

  const handleSend = async (overridePrompt) => {
    const hasOverride = typeof overridePrompt === "string" && overridePrompt.length > 0;
    const promptToSend = hasOverride ? overridePrompt : input;
    const attachmentsToSend = hasOverride ? [] : pendingAttachments;
    if ((!promptToSend.trim() && attachmentsToSend.length === 0) || loading) return;

    const userMessage = {
      id: `msg-user-${Date.now()}`,
      role: "user",
      content: promptToSend.trim(),
      ...(attachmentsToSend.length > 0 ? { attachments: attachmentsToSend } : {}),
    };
    const newHistory = [...messages, userMessage];
    updateActiveMessages(newHistory);
    if (!hasOverride) {
      setInput("");
      setPendingAttachments([]);
    }

    await executePromptHistory(newHistory);
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleRegenerate = async (assistantMsgIndex) => {
    if (loading) return;
    const truncated = messages.slice(0, assistantMsgIndex);
    const hasUser = truncated.some((m) => m.role === "user");
    if (!hasUser) return;
    updateActiveMessages(truncated);
    await executePromptHistory(truncated);
  };

  const handleSaveEditAndResend = async (msgIndex) => {
    if (loading || !editingText.trim()) return;
    const updatedHistory = [
      ...messages.slice(0, msgIndex),
      { ...messages[msgIndex], content: editingText.trim() },
    ];
    setEditingMsgIndex(null);
    setEditingText("");
    updateActiveMessages(updatedHistory);
    await executePromptHistory(updatedHistory);
  };

  const handleNewThread = () => {
    if (loading) return;
    const created = createThread("New Chat");
    const next = [created, ...threads];
    setThreads(next);
    setActiveThreadId(created.id);
    syncThreadsOut(next);
  };

  const handleClearThread = () => {
    if (loading) return;
    updateActiveMessages([{ ...WELCOME_MESSAGE, id: `msg-welcome-${Date.now()}` }], {
      persist: true,
    });
    toast.success("Chat cleared");
  };

  const handleCopyMessage = async (text) => {
    try {
      await navigator.clipboard.writeText(text || "");
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Failed to copy");
    }
  };

  const handleApproveProposal = (msgId, chosenActions) => {
    const resolvedChosen = resolveAttachmentActions(chosenActions, messages);
    onApplyActions(resolvedChosen);
    updateActiveMessages(
      (prev) =>
        prev.map((m) =>
          m.id === msgId
            ? { ...m, proposalApplied: true, actions: resolvedChosen }
            : m
        ),
      { persist: true }
    );
  };

  const handleDiscardProposal = (msgId) => {
    updateActiveMessages(
      (prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, proposalDiscarded: true } : m)),
      { persist: true }
    );
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const quickPills = [
    {
      label: "Audit & Fix",
      icon: Wand2,
      prompt: "Audit the full deck, identify weak slides or repetitive layouts, and fix them.",
    },
    {
      label: "Make Punchy",
      icon: Zap,
      prompt: "Make the active slide punchier, tighter, and scannable with strong action titles.",
    },
    {
      label: "Timeline",
      icon: Clock,
      prompt: "Convert the active slide to a 3-step timeline roadmap layout.",
    },
    {
      label: "Stat Grid",
      icon: LayoutGrid,
      prompt: "Restructure the active slide into a 4-metric stat-grid layout with bold numbers.",
    },
    {
      label: "Notes (All)",
      icon: FileText,
      prompt: "Generate natural presenter speaker notes for every slide in the deck.",
    },
    {
      label: "Refresh Visual",
      icon: ImageIcon,
      prompt: "Generate a sharper visual concept and refresh the image on the active slide.",
    },
  ];

  return (
    <Sheet open={open} onOpenChange={onOpenChange} modal={false}>
      <SheetContent
        side="right"
        hideOverlay={true}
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
          if (images.length > 0) {
            addAttachedFiles(images);
          }
        }}
        className="w-full sm:max-w-md p-0 flex flex-col h-screen max-h-screen fixed inset-y-0 right-0 z-50 bg-zinc-950/95 text-zinc-100 border-l border-zinc-800 shadow-2xl backdrop-blur-xl gap-0 overflow-hidden"
      >
        {isDraggingOver && (
          <div className="absolute inset-0 z-50 bg-zinc-950/85 backdrop-blur-sm border-2 border-dashed border-orange-500 flex flex-col items-center justify-center gap-2 pointer-events-none">
            <div className="w-12 h-12 rounded-2xl bg-orange-500/20 text-orange-400 flex items-center justify-center">
              <ImagePlus className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-white">Drop image to share with Copilot</p>
            <p className="text-[11px] text-zinc-400">Up to {MAX_CHAT_IMAGES} images per message</p>
          </div>
        )}
        {/* Header */}
        <div className="shrink-0 p-3.5 border-b border-zinc-800/80 bg-zinc-900/40 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-orange-500 to-amber-400 flex items-center justify-center text-white shadow-md shadow-orange-500/20 shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <SheetTitle className="text-sm font-semibold tracking-tight text-white flex items-center gap-1.5">
                  SlideOS Copilot
                </SheetTitle>
                <SheetDescription className="sr-only">
                  AI presentation copilot with model selection and chat controls
                </SheetDescription>
                <button
                  type="button"
                  aria-label="Active AI engine"
                  onClick={onOpenSettings}
                  className="mt-0.5 inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full bg-zinc-800 hover:bg-zinc-700 text-orange-300 border border-zinc-700 transition-colors cursor-pointer max-w-[180px] truncate"
                >
                  <Cpu className="w-2.5 h-2.5 shrink-0" />
                  <span className="truncate">
                    {activeEngine.label} • {activeEngine.model}
                  </span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-0.5 pr-6 shrink-0">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Chat tuning and instructions"
                    className={`h-7 w-7 ${showTuning ? "text-orange-400 bg-zinc-800" : "text-zinc-400 hover:text-white hover:bg-zinc-800"}`}
                    onClick={() => setShowTuning((v) => !v)}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Scope & Prompt Controls</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Model settings"
                    className="h-7 w-7 text-zinc-400 hover:text-white hover:bg-zinc-800"
                    onClick={onOpenSettings}
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">AI Engine Hub (Antigravity, Codex, Claude, Ollama)</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Pitch Doctor"
                    className="h-7 w-7 text-emerald-400 hover:text-emerald-300 hover:bg-emerald-950/40"
                    onClick={onOpenPitchDoctor}
                  >
                    <Stethoscope className="w-3.5 h-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Deck Auditor & Pitch Doctor</TooltipContent>
              </Tooltip>
            </div>
          </div>

          {/* Thread & Mode Bar */}
          <div className="flex items-center justify-between gap-1.5 text-[11px]">
            <div className="flex items-center gap-1 min-w-0 flex-1">
              <select
                aria-label="Chat thread"
                value={activeThread.id}
                onChange={(e) => setActiveThreadId(e.target.value)}
                className="h-6 text-[11px] bg-zinc-900 border border-zinc-800 rounded-md px-1.5 text-zinc-200 truncate max-w-[140px] outline-none"
              >
                {threads.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="New chat"
                disabled={loading}
                onClick={handleNewThread}
                className="h-6 w-6 text-zinc-400 hover:text-white"
              >
                <Plus className="w-3 h-3" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Clear chat"
                disabled={loading}
                onClick={handleClearThread}
                className="h-6 w-6 text-zinc-400 hover:text-rose-400"
              >
                <Trash2 className="w-3 h-3" />
              </Button>
            </div>

            <div className="flex items-center bg-zinc-900 border border-zinc-800 rounded-md p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setExecutionMode("auto")}
                className={`px-1.5 py-0.5 rounded text-[10px] font-medium cursor-pointer transition-colors ${
                  executionMode === "auto"
                    ? "bg-orange-600 text-white"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Auto-Apply
              </button>
              <button
                type="button"
                onClick={() => setExecutionMode("review")}
                className={`px-1.5 py-0.5 rounded text-[10px] font-medium cursor-pointer transition-colors ${
                  executionMode === "review"
                    ? "bg-amber-600 text-white"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Approve First
              </button>
            </div>
          </div>

          {/* Active Slide & Scope Strip */}
          <div className="flex items-center justify-between text-[11px] bg-zinc-900/80 px-2.5 py-1.5 rounded-md border border-zinc-800">
            <div className="flex items-center gap-1.5 text-zinc-300">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>
                Slide <strong>{activeIndex + 1}/{slides.length}</strong>
              </span>
              <Badge variant="secondary" className="text-[9px] px-1 py-0 bg-zinc-800 text-zinc-300 border-zinc-700">
                {activeLayout}
              </Badge>
            </div>

            <div className="flex items-center gap-1">
              {[
                { id: "active", label: "Active" },
                { id: "all", label: "All" },
                { id: "range", label: "Range" },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setScope(s.id)}
                  className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer transition-colors ${
                    scope === s.id
                      ? "bg-zinc-700 text-white font-medium"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Collapsible Tuning & Instructions Drawer */}
          {showTuning && (
            <div className="p-2.5 rounded-lg bg-zinc-900/90 border border-zinc-800 space-y-2 text-[11px]">
              {scope === "range" && (
                <div className="flex items-center gap-2">
                  <span className="text-zinc-400 shrink-0">Slides:</span>
                  <Input
                    value={scopeRange}
                    onChange={(e) => setScopeRange(e.target.value)}
                    placeholder="e.g. 2-5"
                    className="h-6 text-[11px] bg-zinc-950 border-zinc-800 text-white"
                  />
                </div>
              )}
              <div>
                <div className="flex items-center justify-between mb-1 text-zinc-400">
                  <span>Creativity</span>
                  <span className="text-zinc-300">{temperature}</span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {[
                    { val: 0.15, label: "Precise" },
                    { val: 0.3, label: "Balanced" },
                    { val: 0.7, label: "Creative" },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setTemperature(opt.val)}
                      className={`py-1 rounded border text-[10px] cursor-pointer ${
                        temperature === opt.val
                          ? "bg-orange-500/15 border-orange-500 text-orange-300"
                          : "bg-zinc-950 border-zinc-800 text-zinc-400"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-zinc-400 block mb-1">Custom Instructions</label>
                <Input
                  value={customInstructions}
                  onChange={(e) => setCustomInstructions(e.target.value)}
                  placeholder="e.g. Keep bullets under 10 words, executive tone"
                  className="h-7 text-[11px] bg-zinc-950 border-zinc-800 text-white"
                />
              </div>
            </div>
          )}
        </div>

        {/* Message Thread */}
        <div
          ref={messagesContainerRef}
          className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 scroll-smooth"
          style={{
            scrollbarWidth: "thin",
            scrollbarColor: "rgba(255,255,255,0.25) rgba(0,0,0,0.2)",
          }}
        >
          {messages.map((msg, idx) => (
            <div
              key={msg.id || idx}
              className={`group flex flex-col ${
                msg.role === "user" ? "items-end" : "items-start"
              }`}
            >
              {msg.role === "assistant" && (
                <div className="flex items-center gap-1.5 mb-1 text-[11px] font-medium text-orange-400">
                  <Bot className="w-3.5 h-3.5" />
                  <span>SlideOS Copilot</span>
                  {msg.model && (
                    <span className="text-[10px] text-zinc-500 font-normal">
                      • {msg.model}
                    </span>
                  )}
                </div>
              )}

              <div
                className={`rounded-2xl px-3.5 py-2.5 text-xs max-w-[90%] leading-relaxed ${
                  msg.role === "user"
                    ? "bg-gradient-to-r from-orange-600 to-amber-600 text-white shadow-sm"
                    : "bg-zinc-900 border border-zinc-800/80 text-zinc-200"
                }`}
              >
                {msg.role === "user" ? (
                  editingMsgIndex === idx ? (
                    <div className="space-y-2 min-w-[210px]">
                      <Textarea
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        rows={2}
                        className="text-xs bg-zinc-950/90 border-zinc-700 text-white min-h-[54px]"
                      />
                      <div className="flex justify-end gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditingMsgIndex(null)}
                          className="h-6 px-2 text-[10px] text-zinc-200"
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleSaveEditAndResend(idx)}
                          className="h-6 px-2 text-[10px] bg-zinc-950 text-white"
                        >
                          Resend
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {msg.attachments.map((att) => {
                            const previewSrc =
                              att.thumbDataUrl ||
                              att.dataUrl ||
                              attachmentCacheRef.current.get(att.id)?.dataUrl;
                            return (
                              <div
                                key={att.id || att.name}
                                className="flex items-center gap-1.5 bg-black/20 rounded-lg p-1 border border-white/15 max-w-[180px]"
                              >
                                {previewSrc ? (
                                  <img
                                    src={previewSrc}
                                    alt={att.name || "Attached image"}
                                    className="w-10 h-10 rounded object-cover shrink-0"
                                  />
                                ) : (
                                  <div className="w-10 h-10 rounded bg-white/10 flex items-center justify-center shrink-0">
                                    <ImageIcon className="w-4 h-4 text-white/80" />
                                  </div>
                                )}
                                <span className="text-[10px] text-white/90 truncate pr-1">
                                  {att.name || "Image"}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                      {msg.content && <div className="whitespace-pre-wrap">{msg.content}</div>}
                    </div>
                  )
                ) : (
                  <>
                    <TraceAccordion trace={msg.trace} />
                    <FormattedMessage content={msg.content} streaming={msg.streaming} />
                  </>
                )}

                {/* Auto-applied actions summary */}
                {msg.actions && msg.actions.length > 0 && !msg.pendingActions?.length && (
                  <div className="mt-2.5 pt-2 border-t border-zinc-800 flex flex-col gap-1">
                    {msg.actions.map((act, actIdx) => (
                      <div
                        key={actIdx}
                        className="flex items-center gap-1.5 text-[10px] text-emerald-400 bg-emerald-950/40 border border-emerald-900/50 px-2 py-0.5 rounded"
                      >
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        <span>
                          Applied: <strong>{act.type.replace(/_/g, " ")}</strong>
                          {act.params?.layout ? ` → ${act.params.layout}` : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Review & Approve card */}
                {msg.pendingActions && msg.pendingActions.length > 0 && (
                  <CopilotActionPreview
                    actions={msg.pendingActions}
                    applied={Boolean(msg.proposalApplied)}
                    discarded={Boolean(msg.proposalDiscarded)}
                    onApply={(chosen) => handleApproveProposal(msg.id, chosen)}
                    onDiscard={() => handleDiscardProposal(msg.id)}
                  />
                )}
              </div>

              {/* Message hover actions */}
              {!msg.streaming && editingMsgIndex !== idx && idx > 0 && (
                <div className="flex items-center gap-1 mt-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                  <button
                    type="button"
                    aria-label="Copy message"
                    onClick={() => handleCopyMessage(msg.content)}
                    className="p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  {msg.role === "user" && !loading && (
                    <button
                      type="button"
                      aria-label="Edit and resend"
                      onClick={() => {
                        setEditingMsgIndex(idx);
                        setEditingText(msg.content);
                      }}
                      className="p-1 text-zinc-500 hover:text-orange-300 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  )}
                  {msg.role === "assistant" && !loading && (
                    <button
                      type="button"
                      aria-label="Regenerate response"
                      onClick={() => handleRegenerate(idx)}
                      className="p-1 text-zinc-500 hover:text-orange-300 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}

          {loading && !messages[messages.length - 1]?.streaming && (
            <div className="flex items-center gap-2 text-xs text-zinc-400 bg-zinc-900 border border-zinc-800 px-3 py-2 rounded-xl w-fit">
              <Loader2 className="w-3.5 h-3.5 text-orange-400 animate-spin" />
              <span>{statusLabel || "Copilot is working on your deck..."}</span>
            </div>
          )}
        </div>

        {/* Quick Action Pills */}
        <div className="shrink-0 px-4 py-2 border-t border-zinc-800/60 bg-zinc-900/30">
          <div className="text-[10px] uppercase tracking-wider text-zinc-400 mb-1.5 font-medium">
            Quick Actions
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {quickPills.map((pill, i) => {
              const Icon = pill.icon;
              return (
                <button
                  key={i}
                  type="button"
                  disabled={loading}
                  onClick={() => handleSend(pill.prompt)}
                  className="flex items-center gap-1 text-[11px] whitespace-nowrap bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white px-2.5 py-1 rounded-full transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Icon className="w-3 h-3 text-orange-400" />
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Input Bar */}
        <div className="shrink-0 p-3 border-t border-zinc-800 bg-zinc-900/90">
          <input
            ref={imageInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            multiple
            aria-label="Attach images to chat"
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              if (files.length > 0) addAttachedFiles(files);
              e.target.value = "";
            }}
          />

          {(pendingAttachments.length > 0 || isProcessingImages) && (
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              {pendingAttachments.map((att) => (
                <div
                  key={att.id}
                  className="group relative flex items-center gap-1.5 bg-zinc-950 border border-zinc-700 rounded-lg p-1 pr-6 max-w-[160px]"
                >
                  <img
                    src={att.thumbDataUrl || att.dataUrl}
                    alt={att.name}
                    className="w-8 h-8 rounded object-cover shrink-0"
                  />
                  <span className="text-[10px] text-zinc-200 truncate">{att.name}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${att.name}`}
                    onClick={() => removePendingAttachment(att.id)}
                    className="absolute right-1 top-1 p-0.5 rounded-full bg-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-700 cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              ))}
              {isProcessingImages && (
                <span className="inline-flex items-center gap-1 text-[10px] text-orange-300 px-2 py-1">
                  <Loader2 className="w-3 h-3 animate-spin" /> Processing image...
                </span>
              )}
            </div>
          )}

          <div className="relative flex items-center">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label="Attach image"
              title={`Attach image (${pendingAttachments.length}/${MAX_CHAT_IMAGES})`}
              disabled={loading || isProcessingImages || pendingAttachments.length >= MAX_CHAT_IMAGES}
              onClick={() => imageInputRef.current?.click()}
              className="absolute left-1.5 z-10 h-7 w-7 rounded-lg text-zinc-400 hover:text-orange-400 hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
            >
              <ImagePlus className="w-3.5 h-3.5" />
            </Button>
            <Textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={(e) => {
                const pastedImages = extractImagesFromClipboard(e.clipboardData);
                if (pastedImages.length > 0) {
                  e.preventDefault();
                  addAttachedFiles(pastedImages);
                }
              }}
              placeholder="Tell Copilot how to edit, drop an image, or Ctrl+V..."
              rows={1}
              className="resize-none pl-10 pr-10 text-xs bg-zinc-950 border-zinc-700 text-white placeholder:text-zinc-500 focus-visible:ring-orange-500/50 min-h-[42px] max-h-[120px] rounded-xl"
            />
            {loading ? (
              <Button
                type="button"
                size="icon"
                aria-label="Stop generation"
                onClick={handleStop}
                className="absolute right-1.5 h-7 w-7 rounded-lg bg-rose-600 hover:bg-rose-500 text-white transition-all cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" />
              </Button>
            ) : (
              <Button
                type="button"
                size="icon"
                aria-label="Send message"
                disabled={(!input.trim() && pendingAttachments.length === 0) || isProcessingImages}
                onClick={() => handleSend()}
                className="absolute right-1.5 h-7 w-7 rounded-lg bg-orange-600 hover:bg-orange-500 text-white disabled:opacity-30 transition-all cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[10px] text-zinc-400 px-1">
            <span>{loading ? (statusLabel || "Running...") : "Enter send • Ctrl+V / drop images"}</span>
            <span className="text-zinc-400">Ctrl+Z to undo anytime</span>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
