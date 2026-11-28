import { useState, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useScroll, useTransform, useSpring } from 'framer-motion';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { themes } from '../../utils/themes';
import { savePresentation } from '../../services/presentationService';
import StudioWalkthroughStage from './StudioWalkthroughStage';
import { HERO_DEMO_DECK } from './slidePreviewHelper';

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

  const defaultThemeObj = useMemo(
    () => themes.find((t) => t.id === 'terra') || themes[0],
    []
  );

  const slides = HERO_DEMO_DECK.slides;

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
        theme: defaultThemeObj.id,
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
        theme: defaultThemeObj,
        themeId: defaultThemeObj.id,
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

          {/* Classy Editorial Serif Headline — Balanced 2-Line Split */}
          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="text-5xl sm:text-6xl md:text-[74px] font-normal tracking-[-0.025em] text-foreground leading-[1.03] max-w-4xl"
            style={{ fontFamily: "'Instrument Serif', Georgia, serif" }}
          >
            <span className="block">Write the outline.</span>
            <em className="block italic text-orange-500 font-normal mt-1">
              Present the deck.
            </em>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="mt-6 text-[15px] sm:text-base text-neutral-400 max-w-xl leading-relaxed font-normal tracking-[-0.005em]"
            style={{ fontFamily: "'Instrument Sans', 'Inter', sans-serif" }}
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
          2. Scroll-Animated Studio Walkthrough Stage (Appears on Scroll)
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
        >
          <StudioWalkthroughStage onOpenDemo={handleOpenDemoInStudio} />
        </motion.div>
      </div>
    </section>
  );
}
