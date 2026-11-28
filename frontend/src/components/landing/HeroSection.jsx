import { useState, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useScroll, useTransform, useSpring } from 'framer-motion';
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
} from 'lucide-react';
import { themes } from '../../utils/themes';
import { savePresentation } from '../../services/presentationService';
import { LiveSlideCanvas } from './LiveSlideCanvas';
import { HERO_DEMO_DECK, toDesignTheme } from './slidePreviewHelper';

const HERO_THEME_IDS = ['terra', 'cornflower', 'noir'];

const PROMPT_STARTERS = [
  {
    label: 'Series A Pitch',
    prompt: 'Series A Pitch Deck for an infrastructure observability platform covering problem, traction, and roadmap',
  },
  {
    label: 'Architecture Review',
    prompt: 'System architecture review: migrating batch ETL pipelines to event-driven streaming',
  },
  {
    label: 'Q4 Product Launch',
    prompt: 'Q4 Product Launch briefing: customer insights, rollout timeline, and positioning pillars',
  },
];

export default function HeroSection() {
  const navigate = useNavigate();
  const [promptText, setPromptText] = useState('');
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [selectedThemeId, setSelectedThemeId] = useState('terra');
  const [stageMode, setStageMode] = useState('visual'); // 'visual' | 'outline'
  const studioTriggerRef = useRef(null);

  // Scroll-linked entrance for the Studio interface below the initial fold
  const { scrollYProgress } = useScroll({
    target: studioTriggerRef,
    offset: ['start 96%', 'start 36%'],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 160,
    damping: 26,
    mass: 0.45,
  });
  const stageOpacity = useTransform(smoothProgress, [0, 0.35, 1], [0, 0.72, 1]);
  const stageY = useTransform(smoothProgress, [0, 1], [64, 0]);
  const stageScale = useTransform(smoothProgress, [0, 1], [0.94, 1]);
  const stageRotateX = useTransform(smoothProgress, [0, 1], [7, 0]);

  const heroThemes = useMemo(
    () => HERO_THEME_IDS.map((id) => themes.find((t) => t.id === id)).filter(Boolean),
    []
  );
  const currentThemeObj = useMemo(
    () => heroThemes.find((t) => t.id === selectedThemeId) || themes[0],
    [heroThemes, selectedThemeId]
  );
  const designTheme = useMemo(
    () => toDesignTheme(currentThemeObj, true),
    [currentThemeObj]
  );

  const slides = HERO_DEMO_DECK.slides;
  const currentSlide = slides[activeSlideIdx];

  const handleSubmitPrompt = (e) => {
    e.preventDefault();
    if (!promptText.trim()) return;
    sessionStorage.setItem('slideos_pending_prompt', promptText.trim());
    navigate('/create');
  };

  const handleOpenDemoInStudio = async () => {
    const content = {
      slides,
      editorSlides: slides,
      slideNotes: [],
      textAmount: 'concise',
    };
    let savedId = null;
    try {
      const res = await savePresentation({
        title: HERO_DEMO_DECK.title,
        prompt: HERO_DEMO_DECK.title,
        content,
        theme: currentThemeObj.id,
        slidesCount: slides.length,
      });
      savedId = res?.data?._id || null;
      window.dispatchEvent(new CustomEvent('refresh-sidebar-decks'));
    } catch {
      // Fallback gracefully into preview even without persistence
    }
    navigate('/preview', {
      state: {
        presentation: { title: HERO_DEMO_DECK.title, slides },
        presentationId: savedId,
        title: HERO_DEMO_DECK.title,
        theme: currentThemeObj,
        themeId: currentThemeObj.id,
        textAmount: 'concise',
      },
    });
  };

  const scrollToStudio = () => {
    const el = document.getElementById('studio-preview');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <section className="relative overflow-hidden">
      {/* ===================================================================
          1. Initial Viewport: Heading + Generate Deck Only
         =================================================================== */}
      <div className="min-h-[calc(100svh-4rem)] max-w-4xl mx-auto px-5 sm:px-6 pt-8 pb-12 flex flex-col items-center justify-center text-center relative">
        <div className="w-full flex flex-col items-center">
          {/* Handwritten Cursive Kicker with Pen-Write & Drawn Arrow Animation */}
          <div className="relative inline-flex flex-col items-center mb-4 max-w-full">
            <div className="relative inline-block">
              <motion.p
                initial={{ clipPath: 'inset(0 100% 0 0)', opacity: 0.25 }}
                animate={{ clipPath: 'inset(0 0% 0 0)', opacity: 1 }}
                transition={{ duration: 1.05, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                className="text-lg sm:text-[22px] font-medium text-neutral-400 leading-snug tracking-wide px-1"
                style={{ fontFamily: "'Caveat', cursive" }}
              >
                Notes, outlines, and PDFs to finished decks — no sign-up required
              </motion.p>

              {/* Moving Pen Nib Synced with Writing Sweep */}
              <motion.span
                aria-hidden="true"
                initial={{ left: '0%', opacity: 0, y: -2 }}
                animate={{
                  left: ['0%', '100%'],
                  opacity: [0, 1, 1, 0],
                  y: [0, -3, 1, -2, 0],
                }}
                transition={{
                  duration: 1.05,
                  delay: 0.08,
                  ease: [0.22, 1, 0.36, 1],
                  times: [0, 0.1, 0.88, 1],
                }}
                className="hidden sm:block pointer-events-none absolute -top-2 -translate-x-1 text-orange-400"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 19l7-7 3 3-7 7-3-3z" />
                  <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" />
                  <path d="M2 2l7.586 7.586" />
                </svg>
              </motion.span>
            </div>

            {/* Hand-Drawn Curved Arrow Pointing Down to Headline */}
            <svg
              aria-hidden="true"
              width="34"
              height="24"
              viewBox="0 0 34 24"
              fill="none"
              className="text-neutral-500 mt-0.5"
            >
              <motion.path
                d="M6 2 C12 8, 18 11, 20 20"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 0.85 }}
                transition={{ duration: 0.45, delay: 0.95, ease: 'easeOut' }}
              />
              <motion.path
                d="M15 16.5 L20.2 20.8 L24 15.5"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 0.85 }}
                transition={{ duration: 0.25, delay: 1.25, ease: 'easeOut' }}
              />
            </svg>
          </div>

          {/* Classy Editorial Serif Headline */}
          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="text-5xl sm:text-6xl md:text-[78px] font-normal tracking-[-0.025em] text-foreground leading-[0.98] max-w-3xl"
            style={{ fontFamily: "'Instrument Serif', Georgia, serif" }}
          >
            Write the outline.{' '}
            <em className="italic text-orange-500 font-normal">Present the deck.</em>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="mt-6 text-[15px] sm:text-base text-neutral-400 max-w-xl leading-relaxed font-normal"
          >
            Describe a topic or paste rough notes. SlideOS structures your narrative, pairs it with
            curated typography, and exports editable PowerPoint or 16:9 PDF.
          </motion.p>

          {/* Clean Prompt Composer */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-xl mt-8 flex flex-col gap-3.5"
          >
            <form
              onSubmit={handleSubmitPrompt}
              className="w-full bg-[#141414] border border-border rounded-xl p-1.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 focus-within:border-orange-500/80 transition-colors"
            >
              <input
                type="text"
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                placeholder="Describe your topic or paste rough notes..."
                aria-label="Presentation topic"
                minLength={2}
                className="flex-1 bg-transparent border-0 px-3 py-2.5 text-sm text-neutral-100 placeholder-neutral-500 outline-none"
              />
              <button
                type="submit"
                disabled={!promptText.trim()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-45 disabled:hover:bg-orange-500 text-white text-xs sm:text-[13px] font-semibold px-5 py-2.5 rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
              >
                <span>Generate Deck</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>

            {/* Subtle Starter Links */}
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-neutral-500">
              <span>Try:</span>
              {PROMPT_STARTERS.map((starter) => (
                <button
                  key={starter.label}
                  type="button"
                  onClick={() => setPromptText(starter.prompt)}
                  className="text-xs font-normal text-neutral-400 hover:text-orange-400 transition-colors cursor-pointer underline decoration-neutral-700 underline-offset-4 hover:decoration-orange-400/60"
                >
                  {starter.label}
                </button>
              ))}
            </div>
          </motion.div>
        </div>

        {/* Subtle Scroll Indicator */}
        <motion.button
          type="button"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.45, delay: 0.38 }}
          onClick={scrollToStudio}
          className="mt-14 sm:mt-16 inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-300 transition-colors cursor-pointer"
        >
          <span>Scroll to preview studio</span>
          <ChevronDown className="w-3.5 h-3.5 animate-bounce" />
        </motion.button>
      </div>

      {/* ===================================================================
          2. Scroll-Animated Studio Screen (Appears on Scroll)
         =================================================================== */}
      <div
        id="studio-preview"
        ref={studioTriggerRef}
        className="max-w-5xl mx-auto px-5 sm:px-6 pt-4 pb-20 sm:pb-28 text-left"
      >
        <motion.div
          style={{
            opacity: stageOpacity,
            y: stageY,
            scale: stageScale,
            rotateX: stageRotateX,
            transformPerspective: 1200,
            transformOrigin: 'center top',
          }}
          className="rounded-2xl border border-border bg-[#141414] shadow-[0_32px_90px_-24px_rgba(0,0,0,0.9)] overflow-hidden"
        >
          {/* Minimal Studio Top Bar */}
          <div className="px-4 sm:px-5 py-3 bg-[#111111] border-b border-border flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-medium text-neutral-300 truncate">
              {HERO_DEMO_DECK.title}
            </span>

            <div className="flex items-center gap-2.5">
              <div
                role="tablist"
                aria-label="Preview surface mode"
                className="inline-flex items-center bg-[#1a1a1a] border border-border rounded-lg p-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={stageMode === 'visual'}
                  onClick={() => setStageMode('visual')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                    stageMode === 'visual'
                      ? 'bg-neutral-800 text-neutral-100'
                      : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  <Eye className="w-3 h-3 text-orange-500" />
                  <span>Visual</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={stageMode === 'outline'}
                  onClick={() => setStageMode('outline')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                    stageMode === 'outline'
                      ? 'bg-neutral-800 text-neutral-100'
                      : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  <FileText className="w-3 h-3 text-orange-500" />
                  <span>Outline</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleOpenDemoInStudio}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/30 text-orange-400 text-[11px] font-semibold transition-colors cursor-pointer"
              >
                <span>Edit in Studio</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Studio Body: Flat Slide List + Live Stage */}
          <div className="grid grid-cols-1 md:grid-cols-12">
            {/* Left Slide Rail */}
            <div className="md:col-span-3 border-b md:border-b-0 md:border-r border-border bg-[#121212] p-2.5 flex md:flex-col gap-1 overflow-x-auto md:overflow-x-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {slides.map((s, idx) => {
                const isActive = idx === activeSlideIdx;
                return (
                  <button
                    key={s.heading}
                    type="button"
                    onClick={() => setActiveSlideIdx(idx)}
                    className={`shrink-0 w-44 md:w-full text-left rounded-lg px-3 py-2.5 transition-colors cursor-pointer flex items-center gap-2.5 border-l-2 ${
                      isActive
                        ? 'bg-[#1e1e1e] border-l-orange-500 text-neutral-100'
                        : 'bg-transparent border-l-transparent text-neutral-400 hover:bg-white/[0.03] hover:text-neutral-200'
                    }`}
                  >
                    <span
                      className={`text-[11px] font-mono shrink-0 ${
                        isActive ? 'text-orange-400' : 'text-neutral-600'
                      }`}
                    >
                      0{idx + 1}
                    </span>
                    <span className="text-xs font-medium truncate">{s.heading}</span>
                  </button>
                );
              })}
            </div>

            {/* Main Stage Viewport */}
            <div className="md:col-span-9 p-4 sm:p-6 bg-[#181818] flex flex-col justify-between gap-4">
              {stageMode === 'visual' ? (
                <div className="rounded-xl overflow-hidden border border-white/10 shadow-xl">
                  <LiveSlideCanvas
                    slide={currentSlide}
                    designTheme={designTheme}
                    index={activeSlideIdx}
                    total={slides.length}
                  />
                </div>
              ) : (
                <div className="aspect-video w-full rounded-xl border border-border bg-[#141414] p-5 sm:p-7 flex flex-col justify-between overflow-y-auto">
                  <div>
                    <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
                      <span className="text-xs font-medium text-orange-400">
                        Slide 0{activeSlideIdx + 1}
                      </span>
                      <span className="text-xs text-neutral-500">{currentSlide.layout}</span>
                    </div>

                    <h3 className="text-lg sm:text-xl font-semibold text-neutral-100 mb-3">
                      {currentSlide.heading}
                    </h3>

                    <ul className="space-y-2">
                      {currentSlide.content.map((item, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2.5 text-xs sm:text-sm text-neutral-300 leading-relaxed"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-orange-500 mt-1.5 shrink-0" />
                          <span className="whitespace-pre-line">{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-3 border-t border-border/60 text-[11px] text-neutral-500">
                    Synced directly with Visual Stage and PowerPoint export
                  </div>
                </div>
              )}

              {/* Single Quiet Footer Row Inside Stage */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {heroThemes.map((t) => {
                    const active = t.id === selectedThemeId;
                    const dotColor = t.darkColors ? t.darkColors.primary : t.colors.primary;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedThemeId(t.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[#242424] text-white border border-neutral-600'
                            : 'text-neutral-400 hover:text-neutral-200 border border-transparent'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: dotColor }}
                        />
                        <span>{t.name.split(' ')[0]}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveSlideIdx((prev) => (prev - 1 + slides.length) % slides.length)
                    }
                    aria-label="Previous slide"
                    className="p-1.5 rounded-md border border-border bg-[#141414] text-neutral-300 hover:text-white transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[11px] font-mono text-neutral-400 px-2 whitespace-nowrap">
                    {activeSlideIdx + 1} / {slides.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveSlideIdx((prev) => (prev + 1) % slides.length)}
                    aria-label="Next slide"
                    className="p-1.5 rounded-md border border-border bg-[#141414] text-neutral-300 hover:text-white transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
