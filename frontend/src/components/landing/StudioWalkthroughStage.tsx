import { useMemo } from 'react';
import {
  ArrowUpRight,
  Bot,
  Check,
  FileText,
  Layers,
  LayoutGrid,
  Send,
  SlidersHorizontal,
} from 'lucide-react';
import {
  Badge,
  Button,
  Collapse,
  Field,
  Spinner,
  Stage,
  Stream,
  Window,
} from '../stageshow-kit';
import { themes } from '../../utils/themes';
import { LiveSlideCanvas } from './LiveSlideCanvas';
import { HERO_DEMO_DECK, toDesignTheme } from './slidePreviewHelper';
import './StudioWalkthroughStage.css';

type Phase = 'prompt' | 'studio';
type CopilotStatus = 'idle' | 'thinking' | 'applied';

interface WalkthroughState {
  phase: Phase;
  prompt: string;
  promptFocused: boolean;
  generating: boolean;
  activeSlideIdx: number;
  copilotOpen: boolean;
  copilotPrompt: string;
  copilotFocused: boolean;
  copilotStatus: CopilotStatus;
  copilotThinkWords: number;
  slideTransformed: boolean;
}

const PROMPT_TEXT = 'Q4 Product & Platform Roadmap';
const AGENT_PROMPT = 'Convert to 2x2 cards';
const AGENT_THOUGHT =
  'Restructuring Slide 02 metrics into a 2x2 executive card matrix.';
const THOUGHT_WORD_COUNT = AGENT_THOUGHT.split(' ').length;

const REST_POINT = {
  wide: { x: 840, y: 472 },
  compact: { x: 306, y: 422 },
};

const INITIAL_STATE: WalkthroughState = {
  phase: 'prompt',
  prompt: '',
  promptFocused: false,
  generating: false,
  activeSlideIdx: 0,
  copilotOpen: false,
  copilotPrompt: '',
  copilotFocused: false,
  copilotStatus: 'idle',
  copilotThinkWords: 0,
  slideTransformed: false,
};

const POSTER_STATE: WalkthroughState = {
  phase: 'studio',
  prompt: PROMPT_TEXT,
  promptFocused: false,
  generating: false,
  activeSlideIdx: 1,
  copilotOpen: true,
  copilotPrompt: AGENT_PROMPT,
  copilotFocused: false,
  copilotStatus: 'applied',
  copilotThinkWords: THOUGHT_WORD_COUNT,
  slideTransformed: true,
};

const LAYOUT_LABELS: Record<string, string> = {
  'title-slide': 'Title Cover',
  'stat-grid': 'Stat Grid',
  modern: '2x2 Cards',
  timeline: 'Timeline',
  'two-column': 'Two-Column',
};

const TRANSFORMED_SLIDE_2 = {
  heading: 'Core Delivery Benchmarks',
  content: [
    'Synchronized web layout geometry, typography, and native OpenXML export.',
    '16:9 Widescreen Engine\nIdentical layout coordinates shared across web canvas and PowerPoint.',
    '12 Typographic Systems\nCurated font pairings and palette tokens ready out of the box.',
    '1.8s Debounced Autosave\nAutomatic cloud & local saves paired with full undo history.',
    '1:1 Editable PPTX\nNative OpenXML shapes, cards, and text exported client-side.',
  ],
  layout: 'modern',
};

const SCRIPT = async (a: any) => {
  // Beat 1: Move to prompt composer and type deck topic
  await a.wait(420);
  await a.move({ at: 'prompt-box', x: 0.24, y: 0.5 });
  await a.click('prompt-box');
  a.set({ promptFocused: true });
  await a.type('prompt', PROMPT_TEXT, { interval: 32 });
  await a.wait(240);
  a.set({ promptFocused: false });

  // Beat 2: Click Generate -> brief spinner -> reveal generated deck in Studio
  await a.move({ at: 'generate-btn', x: 0.82, y: 0.58 });
  await a.click('generate-btn');
  a.set({ generating: true });
  await a.wait(820);
  a.set({
    phase: 'studio',
    generating: false,
    activeSlideIdx: 0,
  });
  await a.wait(820);

  // Inspect Slide 02 in left slide rail
  await a.move({ at: 'slide-02', x: 0.72, y: 0.5 });
  await a.click('slide-02');
  a.set({ activeSlideIdx: 1 });
  await a.wait(650);

  // Beat 3: Open SlideOS Copilot AI Agent
  await a.move({ at: 'copilot-btn', x: 0.8, y: 0.55 });
  await a.click('copilot-btn');
  a.set({ copilotOpen: true });
  await a.wait(460);

  // Ask Copilot to transform layout
  await a.move({ at: 'copilot-input', x: 0.28, y: 0.5 });
  await a.click('copilot-input');
  a.set({ copilotFocused: true });
  await a.type('copilotPrompt', AGENT_PROMPT, { interval: 34 });
  await a.wait(180);
  a.set({ copilotFocused: false });

  await a.move({ at: 'copilot-send', x: 0.55, y: 0.55 });
  await a.click('copilot-send');
  a.set({ copilotStatus: 'thinking', copilotThinkWords: 0 });

  for (let i = 1; i <= THOUGHT_WORD_COUNT; i += 2) {
    await a.wait(95);
    a.set({ copilotThinkWords: Math.min(i + 1, THOUGHT_WORD_COUNT) });
  }
  await a.wait(320);

  // Execute live slide edit
  a.set({
    copilotStatus: 'applied',
    slideTransformed: true,
  });

  // Beat 4: Settle cursor gently off result and hold
  await a.move(REST_POINT);
  await a.wait(2400);

  // Graceful unwind back to INITIAL_STATE so loop seam is seamless
  a.set({
    copilotOpen: false,
    copilotStatus: 'idle',
    copilotPrompt: '',
    copilotThinkWords: 0,
  });
  await a.wait(260);
  a.set(INITIAL_STATE);
  await a.wait(360);
};

interface StudioWalkthroughStageProps {
  onOpenDemo?: () => void;
}

export default function StudioWalkthroughStage({
  onOpenDemo,
}: StudioWalkthroughStageProps) {
  const terraTheme = useMemo(
    () => themes.find((t) => t.id === 'terra') || themes[0],
    []
  );
  const designTheme = useMemo(() => toDesignTheme(terraTheme, true), [terraTheme]);

  const baseSlides = HERO_DEMO_DECK.slides;

  return (
    <div className="slideos-walkthrough relative w-full">
      <Stage<WalkthroughState>
        width={960}
        height={540}
        compact={{ below: 640, width: 360, height: 496 }}
        theme="dark"
        accent="#f97316"
        tokens={{
          '--ss-canvas': '#141414',
          '--ss-surface': '#19191b',
          '--ss-chrome': '#111113',
          '--ss-raised': '#222226',
          '--ss-well': '#111113',
          '--ss-line': 'rgba(255, 255, 255, 0.08)',
          '--ss-font': "'Instrument Sans', system-ui, sans-serif",
        }}
        initial={INITIAL_STATE}
        poster={POSTER_STATE}
        script={SCRIPT}
        play="loop"
        cursor={{
          at: REST_POINT,
          style: 'arrow',
          ripple: true,
          idle: 4500,
        }}
        fill
        unframed
      >
        {(s, _rect, layout) => {
          const isCompact = layout === 'compact';
          const slides = s.slideTransformed
            ? [baseSlides[0], TRANSFORMED_SLIDE_2, baseSlides[2], baseSlides[3]]
            : baseSlides;
          const activeSlide = slides[s.activeSlideIdx] || slides[0];

          return (
            <Window
              title={
                s.phase === 'prompt'
                  ? 'SlideOS — New Presentation'
                  : 'Q4 Product & Platform Roadmap'
              }
              lights="grey"
              style={{ width: '100%', height: '100%' }}
              toolbar={
                <div className="flex items-center gap-2">
                  {!isCompact && (
                    <Badge tone={s.slideTransformed ? 'success' : 'neutral'} dot>
                      {s.slideTransformed
                        ? 'Synced · 2x2 Cards'
                        : s.phase === 'studio'
                        ? '16:9 Visual Stage'
                        : 'Draft'}
                    </Badge>
                  )}
                  <Button
                    data-target="copilot-btn"
                    variant={s.copilotOpen ? 'primary' : 'secondary'}
                    size="small"
                    icon={<Bot size={12} />}
                  >
                    Copilot
                  </Button>
                </div>
              }
            >
              <div className="slideos-stage-shell">
                {/* Phase 1: Prompt Composer */}
                <div
                  className="slideos-phase-layer"
                  data-active={s.phase === 'prompt' ? 'true' : 'false'}
                >
                  <div className="slideos-composer-wrap">
                    <div
                      className={`slideos-composer-card ${
                        isCompact ? 'slideos-composer-card--compact' : ''
                      }`}
                    >
                      <div className="slideos-composer-kicker">
                        <Layers size={12} color="#fb923c" />
                        <span>SlideOS Studio · Prompt to Structured Deck</span>
                      </div>

                      <div className="slideos-composer-title">
                        Turn an outline into a cohesive deck
                      </div>

                      <div
                        className={`slideos-composer-row ${
                          isCompact ? 'slideos-composer-row--compact' : ''
                        }`}
                      >
                        <div className="flex-1 min-w-0">
                          <Field
                            value={s.prompt}
                            placeholder="Describe your presentation topic..."
                            focused={s.promptFocused}
                            box={{ 'data-target': 'prompt-box' }}
                          />
                        </div>
                        <Button
                          data-target="generate-btn"
                          variant="primary"
                          size="large"
                          icon={
                            s.generating ? (
                              <Spinner size={12} />
                            ) : (
                              <LayoutGrid size={12} />
                            )
                          }
                        >
                          {s.generating ? 'Generating' : 'Generate'}
                        </Button>
                      </div>

                      <div className="slideos-starter-row">
                        <span
                          style={{
                            fontSize: 10.5,
                            color: '#6b6b72',
                            marginRight: 2,
                          }}
                        >
                          Starters:
                        </span>
                        <span
                          className="slideos-starter-pill"
                          data-selected={s.prompt.length > 0 ? 'true' : 'false'}
                        >
                          Q4 Roadmap
                        </span>
                        <span className="slideos-starter-pill">Series A Pitch</span>
                        <span className="slideos-starter-pill">Architecture Review</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Phase 2 & 3: Generated Studio + SlideOS Copilot */}
                <div
                  className="slideos-phase-layer"
                  data-active={s.phase === 'studio' ? 'true' : 'false'}
                >
                  {isCompact ? (
                    /* Mobile / Compact Walkthrough Scene */
                    <div className="slideos-compact-studio">
                      <div className="slideos-compact-tabs">
                        <div
                          className="slideos-compact-tab"
                          data-active={s.activeSlideIdx === 0 ? 'true' : 'false'}
                        >
                          <span style={{ color: '#fb923c', fontVariantNumeric: 'tabular-nums' }}>
                            01
                          </span>
                          <span>Roadmap</span>
                        </div>
                        <div
                          data-target="slide-02"
                          data-cursor="pointer"
                          className="slideos-compact-tab"
                          data-active={s.activeSlideIdx === 1 ? 'true' : 'false'}
                        >
                          <span style={{ color: '#fb923c', fontVariantNumeric: 'tabular-nums' }}>
                            02
                          </span>
                          <span>Benchmarks</span>
                        </div>
                        <div className="slideos-compact-tab">
                          <span style={{ color: '#fb923c', fontVariantNumeric: 'tabular-nums' }}>
                            03
                          </span>
                          <span>Timeline</span>
                        </div>
                      </div>

                      <div
                        className="slideos-slide-frame slideos-slide-canvas-guard"
                        data-transformed={s.slideTransformed ? 'true' : 'false'}
                      >
                        <LiveSlideCanvas
                          slide={activeSlide}
                          designTheme={designTheme}
                          index={s.activeSlideIdx}
                          total={slides.length}
                        />
                      </div>

                      <Collapse open={s.copilotOpen} reveal="drop" from="below">
                        <div className="slideos-compact-copilot">
                          <div className="slideos-copilot-head" style={{ paddingBottom: 6 }}>
                            <div className="slideos-copilot-identity">
                              <div className="slideos-copilot-avatar">
                                <Bot size={12} />
                              </div>
                              <div>
                                <div className="slideos-copilot-name">
                                  SlideOS Copilot
                                </div>
                              </div>
                            </div>
                            <Badge
                              tone={
                                s.copilotStatus === 'applied' ? 'success' : 'accent'
                              }
                            >
                              {s.copilotStatus === 'applied'
                                ? 'Applied'
                                : `Slide 0${s.activeSlideIdx + 1}`}
                            </Badge>
                          </div>

                          <div className="slideos-copilot-composer">
                            <div className="flex-1 min-w-0">
                              <Field
                                value={s.copilotPrompt}
                                placeholder="Ask Copilot to edit slide..."
                                focused={s.copilotFocused}
                                box={{ 'data-target': 'copilot-input' }}
                              />
                            </div>
                            <Button
                              data-target="copilot-send"
                              variant="primary"
                              size="medium"
                              icon={<Send size={11} />}
                            />
                          </div>

                          <Collapse open={s.copilotStatus !== 'idle'}>
                            <div className="slideos-thought-box">
                              <div className="slideos-thought-head">
                                <span>
                                  {s.copilotStatus === 'thinking'
                                    ? 'Reasoning on Slide 02…'
                                    : 'Layout Updated · 2x2 Cards'}
                                </span>
                                {s.copilotStatus === 'thinking' ? (
                                  <Spinner size={10} />
                                ) : (
                                  <Check size={11} color="#4ade80" />
                                )}
                              </div>
                              <Stream text={AGENT_THOUGHT} count={s.copilotThinkWords} />
                            </div>
                          </Collapse>
                        </div>
                      </Collapse>

                      {!s.copilotOpen && (
                        <div
                          className="slideos-canvas-meta"
                          style={{ paddingTop: 4 }}
                        >
                          <span>Theme: Terra</span>
                          <span>{LAYOUT_LABELS[activeSlide.layout] || 'Visual Slide'}</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Wide Desktop Studio Scene */
                    <div className="slideos-studio-grid">
                      {/* Left Slide Rail */}
                      <div className="slideos-rail">
                        <div className="slideos-rail-label">Deck Slides</div>
                        {slides.map((sl, idx) => {
                          const active = idx === s.activeSlideIdx;
                          return (
                            <div
                              key={sl.heading}
                              data-target={idx === 1 ? 'slide-02' : undefined}
                              data-cursor="pointer"
                              className="slideos-rail-item"
                              data-active={active ? 'true' : 'false'}
                            >
                              <span className="slideos-rail-num">0{idx + 1}</span>
                              <span className="truncate">{sl.heading}</span>
                            </div>
                          );
                        })}

                        <div
                          style={{
                            marginTop: 'auto',
                            padding: '10px 8px 4px',
                            borderTop: '1px solid rgba(255,255,255,0.06)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 6,
                          }}
                        >
                          <div className="flex items-center gap-1.5 text-[10.5px] text-neutral-400">
                            <FileText size={11} color="#fb923c" />
                            <span>PPTX & 16:9 PDF synced</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[10.5px] text-neutral-500">
                            <SlidersHorizontal size={11} />
                            <span>Theme: Terra Dark</span>
                          </div>
                        </div>
                      </div>

                      {/* Center Slide Canvas */}
                      <div className="slideos-canvas-pane">
                        <div
                          className="slideos-slide-frame slideos-slide-canvas-guard"
                          data-transformed={s.slideTransformed ? 'true' : 'false'}
                        >
                          <LiveSlideCanvas
                            slide={activeSlide}
                            designTheme={designTheme}
                            index={s.activeSlideIdx}
                            total={slides.length}
                          />
                        </div>

                        <div className="slideos-canvas-meta">
                          <div className="flex items-center gap-2">
                            <span
                              style={{
                                width: 7,
                                height: 7,
                                borderRadius: 999,
                                background: designTheme.primary,
                                display: 'inline-block',
                              }}
                            />
                            <span>
                              Slide 0{s.activeSlideIdx + 1} of {slides.length} ·{' '}
                              <strong style={{ color: '#e5e5e5', fontWeight: 500 }}>
                                {LAYOUT_LABELS[activeSlide.layout] || 'Visual Slide'}
                              </strong>
                            </span>
                          </div>
                          <span>Real SlideStage engine</span>
                        </div>
                      </div>

                      {/* Right Copilot AI Agent Panel */}
                      <div
                        className="slideos-copilot-drawer"
                        data-open={s.copilotOpen ? 'true' : 'false'}
                      >
                        <div className="slideos-copilot-inner">
                          <div className="flex flex-col gap-2.5">
                            <div className="slideos-copilot-head">
                              <div className="slideos-copilot-identity">
                                <div className="slideos-copilot-avatar">
                                  <Bot size={12} />
                                </div>
                                <div>
                                  <div className="slideos-copilot-name">
                                    SlideOS Copilot
                                  </div>
                                  <div className="slideos-copilot-sub">
                                    Inspects canvas & edits live
                                  </div>
                                </div>
                              </div>
                              <Badge tone="accent">
                                Slide 0{s.activeSlideIdx + 1}
                              </Badge>
                            </div>

                            <Collapse open={s.copilotStatus !== 'idle'}>
                              <div className="slideos-thought-box">
                                <div className="slideos-thought-head">
                                  <span>
                                    {s.copilotStatus === 'thinking'
                                      ? 'Planning edit…'
                                      : 'Thought'}
                                  </span>
                                  {s.copilotStatus === 'thinking' && (
                                    <Spinner size={10} />
                                  )}
                                </div>
                                <Stream
                                  text={AGENT_THOUGHT}
                                  count={s.copilotThinkWords}
                                />
                              </div>
                            </Collapse>

                            <Collapse
                              open={s.copilotStatus === 'applied'}
                              reveal="drop"
                              from="above"
                            >
                              <div className="slideos-applied-card">
                                <div className="slideos-applied-title">
                                  <Check size={12} />
                                  <span>Applied Layout Change</span>
                                </div>
                                <div className="slideos-applied-desc">
                                  Converted Slide 02 into a 2x2 card grid on Terra Dark.
                                </div>
                              </div>
                            </Collapse>
                          </div>

                          <div className="slideos-copilot-composer">
                            <div className="flex-1 min-w-0">
                              <Field
                                value={s.copilotPrompt}
                                placeholder="Ask Copilot to transform…"
                                focused={s.copilotFocused}
                                box={{ 'data-target': 'copilot-input' }}
                              />
                            </div>
                            <Button
                              data-target="copilot-send"
                              variant="primary"
                              size="medium"
                              icon={<Send size={11} />}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </Window>
          );
        }}
      </Stage>

      {onOpenDemo && (
        <div className="mt-4 flex items-center justify-end px-1">
          <button
            type="button"
            onClick={onOpenDemo}
            className="group inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#19191b] hover:bg-[#222226] border border-white/10 hover:border-white/20 text-neutral-100 text-xs font-medium tracking-[-0.005em] shadow-[0_1px_2px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.06)] transition-all duration-150 cursor-pointer active:translate-y-px"
          >
            <span>Open Demo in Studio</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-neutral-400 group-hover:text-orange-400 transition-all duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </button>
        </div>
      )}
    </div>
  );
}
