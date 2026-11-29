import React, { useState, useRef, useEffect } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "../ui/sheet";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Card } from "../ui/card";
import { Textarea } from "../ui/textarea";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "../ui/tooltip";
import {
  Bot,
  Send,
  Loader2,
  CheckCircle2,
  Zap,
  Stethoscope,
  Clock,
  LayoutGrid,
  FileText,
  Settings2,
} from "lucide-react";
import { sendAgentMessageStream } from "../../services/agentService";
import { toast } from "sonner";

function renderInlineFormatting(text) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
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

export default function SlideAgentSidebar({
  open,
  onOpenChange,
  slides,
  activeIndex,
  theme,
  presentationTitle,
  onApplyActions,
  onOpenPitchDoctor,
  onOpenSettings,
}) {
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content:
        "Hi! I'm your **SlideOS Copilot**. I can see your presentation in real-time. Ask me to change layouts, sharpen your copy, format timelines, or audit and refine your deck!",
      actions: [],
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesContainerRef = useRef(null);
  const textareaRef = useRef(null);

  const activeSlide = slides[activeIndex] || {};
  const activeLayout = activeSlide.layout || activeSlide.layoutPattern || "content-only";

  // Isolate auto-scrolling to the message container only (prevents page/cursor jumping)
  useEffect(() => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const handleSend = async (overridePrompt) => {
    const promptToSend = overridePrompt || input;
    if (!promptToSend.trim() || loading) return;

    const userMessage = { role: "user", content: promptToSend.trim() };
    const newHistory = [...messages, userMessage];
    setMessages(newHistory);
    if (!overridePrompt) setInput("");
    setLoading(true);

    let streamStarted = false;

    try {
      const response = await sendAgentMessageStream({
        messages: newHistory.map((m) => ({ role: m.role, content: m.content })),
        deck: {
          title: presentationTitle,
          slides,
          theme,
        },
        activeIndex,
        onChunk: (delta) => {
          setMessages((prev) => {
            if (!streamStarted) {
              streamStarted = true;
              return [
                ...prev,
                {
                  role: "assistant",
                  content: delta,
                  actions: [],
                  streaming: true,
                },
              ];
            }
            const next = [...prev];
            const last = next[next.length - 1];
            next[next.length - 1] = {
              ...last,
              content: (last.content || "") + delta,
              streaming: true,
            };
            return next;
          });
        },
      });

      const finalReply = response?.reply || "Done!";
      const finalActions = Array.isArray(response?.actions) ? response.actions : [];

      setMessages((prev) => {
        if (!streamStarted) {
          return [
            ...prev,
            {
              role: "assistant",
              content: finalReply,
              actions: finalActions,
              streaming: false,
            },
          ];
        }
        const next = [...prev];
        next[next.length - 1] = {
          ...next[next.length - 1],
          content: finalReply,
          actions: finalActions,
          streaming: false,
        };
        return next;
      });

      if (finalActions.length > 0) {
        onApplyActions(finalActions);
      }
    } catch (err) {
      toast.error(err.message || "Copilot encountered an error");
      setMessages((prev) => {
        const cleaned = streamStarted ? prev.slice(0, -1) : prev;
        return [
          ...cleaned,
          {
            role: "assistant",
            content: "Sorry, I ran into an error processing that request. Please try again.",
            actions: [],
            streaming: false,
          },
        ];
      });
    } finally {
      setLoading(false);
      setTimeout(() => textareaRef.current?.focus(), 50);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const quickPills = [
    {
      label: "Make Punchy",
      icon: Zap,
      prompt: "Make the active slide punchier, tighter, and scannable with strong action titles.",
    },
    {
      label: "Convert to Timeline",
      icon: Clock,
      prompt: "Convert the active slide to a 3-step timeline roadmap layout.",
    },
    {
      label: "Stat Grid",
      icon: LayoutGrid,
      prompt: "Restructure the active slide into a 4-metric stat-grid layout with bold numbers.",
    },
    {
      label: "Speaker Notes",
      icon: FileText,
      prompt: "Generate natural presenter speaker notes for the active slide.",
    },
  ];

  return (
    <Sheet open={open} onOpenChange={onOpenChange} modal={false}>
      <SheetContent
        side="right"
        hideOverlay={true}
        className="w-full sm:max-w-md p-0 flex flex-col h-screen max-h-screen fixed inset-y-0 right-0 z-50 bg-zinc-950/95 text-zinc-100 border-l border-zinc-800 shadow-2xl backdrop-blur-xl gap-0 overflow-hidden"
      >
        {/* Header - Fixed Height */}
        <div className="shrink-0 p-4 border-b border-zinc-800/80 bg-zinc-900/40">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-orange-500 to-amber-400 flex items-center justify-center text-white shadow-md shadow-orange-500/20">
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <SheetTitle className="text-sm font-semibold tracking-tight text-white flex items-center gap-2">
                  SlideOS Copilot
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-orange-500/40 text-orange-400 bg-orange-500/10">
                    Agentic AI
                  </Badge>
                </SheetTitle>
                <SheetDescription className="text-xs text-zinc-400">
                  Inspects canvas & executes live edits
                </SheetDescription>
              </div>
            </div>

            <div className="flex items-center gap-1 pr-6">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-zinc-400 hover:text-white hover:bg-zinc-800"
                    onClick={onOpenSettings}
                  >
                    <Settings2 className="w-4 h-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Model Settings (Free / Ollama / Custom)</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-emerald-400 hover:text-emerald-300 hover:bg-emerald-950/40"
                    onClick={onOpenPitchDoctor}
                  >
                    <Stethoscope className="w-4 h-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Deck Auditor & Pitch Doctor</TooltipContent>
              </Tooltip>
            </div>
          </div>

          {/* Active Slide Context Indicator */}
          <div className="mt-3 flex items-center justify-between text-[11px] bg-zinc-900/80 px-2.5 py-1.5 rounded-md border border-zinc-800">
            <div className="flex items-center gap-1.5 text-zinc-300">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Context: <strong>Slide {activeIndex + 1} of {slides.length}</strong></span>
            </div>
            <Badge variant="secondary" className="text-[10px] bg-zinc-800 text-zinc-300 border-zinc-700">
              {activeLayout}
            </Badge>
          </div>
        </div>

        {/* Message Thread - Strict min-h-0 container with dedicated scrollbar / slider */}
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
              key={idx}
              className={`flex flex-col ${
                msg.role === "user" ? "items-end" : "items-start"
              }`}
            >
              {msg.role === "assistant" && (
                <div className="flex items-center gap-1.5 mb-1 text-[11px] font-medium text-orange-400">
                  <Bot className="w-3.5 h-3.5" />
                  SlideOS Copilot
                </div>
              )}

              <div
                className={`rounded-2xl px-3.5 py-2.5 text-xs max-w-[88%] leading-relaxed ${
                  msg.role === "user"
                    ? "bg-gradient-to-r from-orange-600 to-amber-600 text-white shadow-sm"
                    : "bg-zinc-900 border border-zinc-800/80 text-zinc-200"
                }`}
              >
                {msg.role === "user" ? (
                  <div className="whitespace-pre-wrap">{msg.content}</div>
                ) : (
                  <FormattedMessage content={msg.content} streaming={msg.streaming} />
                )}

                {/* Actions summary pill */}
                {msg.actions && msg.actions.length > 0 && (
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
              </div>
            </div>
          ))}

          {loading && !messages[messages.length - 1]?.streaming && (
            <div className="flex items-center gap-2 text-xs text-zinc-400 bg-zinc-900 border border-zinc-800 px-3 py-2 rounded-xl w-fit">
              <Loader2 className="w-3.5 h-3.5 text-orange-400 animate-spin" />
              <span>Copilot is working on your deck...</span>
            </div>
          )}
        </div>

        {/* Quick Action Pills - Fixed Bottom */}
        <div className="shrink-0 px-4 py-2 border-t border-zinc-800/60 bg-zinc-900/30">
          <div className="text-[10px] uppercase tracking-wider text-zinc-400 mb-1.5 font-medium">
            Quick Actions
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {quickPills.map((pill, i) => {
              const Icon = pill.icon;
              return (
                <button
                  key={i}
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

        {/* Input Bar - Permanently Pinned at Bottom */}
        <div className="shrink-0 p-3 border-t border-zinc-800 bg-zinc-900/90">
          <div className="relative flex items-center">
            <Textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Tell Copilot how to edit, restructure, or rewrite..."
              rows={1}
              className="resize-none pr-10 text-xs bg-zinc-950 border-zinc-700 text-white placeholder:text-zinc-500 focus-visible:ring-orange-500/50 min-h-[42px] max-h-[120px] rounded-xl"
            />
            <Button
              size="icon"
              disabled={!input.trim() || loading}
              onClick={() => handleSend()}
              className="absolute right-1.5 h-7 w-7 rounded-lg bg-orange-600 hover:bg-orange-500 text-white disabled:opacity-30 transition-all cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </Button>
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[10px] text-zinc-400 px-1">
            <span>Press <strong>Enter</strong> to send • Live in-canvas</span>
            <span className="text-zinc-400">Ctrl+Z to undo anytime</span>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
