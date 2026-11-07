import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  LayoutGrid, 
  Columns, 
  Quote, 
  FileDown, 
  CheckCircle2, 
  GripVertical, 
  ArrowUpDown, 
  Palette, 
  Layers,
  ArrowRight
} from 'lucide-react';
import { themes } from '../utils/themes';

export default function StageshowBentoGrid({ onExploreWorkspace }) {
  // 1. Layout Morphing State
  const [activeLayoutTab, setActiveLayoutTab] = useState('grid'); // 'grid' | 'split' | 'highlight'

  // 2. Drag & Reorder Demo State
  const [slidesOrder, setSlidesOrder] = useState([
    { id: 's1', num: '01', title: 'Executive Summary', tag: 'Strategy' },
    { id: 's2', num: '02', title: 'Market Opportunity ($48B)', tag: 'Traction' },
    { id: 's3', num: '03', title: 'Product & Architecture', tag: 'Tech' },
  ]);

  const handleSwapSlides = () => {
    setSlidesOrder((prev) => [prev[1], prev[0], prev[2]]);
  };

  // 3. Theme Palette Switcher State
  const [selectedThemeId, setSelectedThemeId] = useState('cosmos');
  const previewThemes = themes.slice(0, 5);
  const currentPreviewTheme = themes.find((t) => t.id === selectedThemeId) || themes[0];

  return (
    <div className="w-full grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 text-left select-none">
      
      {/* =========================================================================
          BENTO CARD 1: Layout Morphing Lab (Spans 2 columns on large screens)
         ========================================================================= */}
      <motion.div 
        whileHover={{ y: -4 }}
        transition={{ type: "spring", stiffness: 350, damping: 25 }}
        className="lg:col-span-2 rounded-2xl border border-border/80 bg-card/60 backdrop-blur-md p-6 sm:p-7 flex flex-col justify-between overflow-hidden relative group hover:border-orange-500/50 transition-colors shadow-[0_20px_48px_-12px_rgba(0,0,0,0.35)]"
      >
        {/* Subtle background glow */}
        <div className="absolute -top-16 -right-16 w-60 h-60 rounded-full bg-orange-500/10 blur-3xl pointer-events-none group-hover:bg-orange-500/15 transition-all" />

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 relative z-10">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-orange-400 bg-orange-500/15 border border-orange-500/30 px-2.5 py-1 rounded-full mb-2">
              <span className="w-1.5 h-1.5 rounded-full bg-orange-400" />
              <span>Declarative Layout Engine</span>
            </div>
            <h3 className="text-xl font-extrabold text-slate-100 tracking-tight">
              Instant Layout Morphing
            </h3>
            <p className="text-xs sm:text-sm text-slate-400 font-medium mt-1 max-w-md leading-relaxed">
              SlideOS dynamically redistributes text, metrics, and cards. Switch formats in one click without breaking visual rhythm.
            </p>
          </div>

          {/* Interactive Layout Switcher Tabs */}
          <div className="flex items-center gap-1 bg-zinc-900/90 p-1 rounded-xl border border-border/80 self-start sm:self-center">
            <button
              onClick={() => setActiveLayoutTab('grid')}
              className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                activeLayoutTab === 'grid' 
                  ? 'bg-orange-500 text-white shadow-xs' 
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Metrics Grid</span>
            </button>

            <button
              onClick={() => setActiveLayoutTab('split')}
              className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                activeLayoutTab === 'split' 
                  ? 'bg-orange-500 text-white shadow-xs' 
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Columns className="w-3.5 h-3.5" />
              <span>Two Column</span>
            </button>

            <button
              onClick={() => setActiveLayoutTab('highlight')}
              className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                activeLayoutTab === 'highlight' 
                  ? 'bg-orange-500 text-white shadow-xs' 
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Quote className="w-3.5 h-3.5" />
              <span>Highlight</span>
            </button>
          </div>
        </div>

        {/* Live Morphing Canvas Area */}
        <div className="w-full rounded-xl bg-zinc-950/80 border border-white/10 p-5 relative min-h-[170px] flex flex-col justify-center overflow-hidden">
          <AnimatePresence mode="wait">
            
            {/* View A: Metrics Grid */}
            {activeLayoutTab === 'grid' && (
              <motion.div
                key="grid"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-3"
              >
                <div className="rounded-lg bg-zinc-900 border border-border/80 p-3.5 flex flex-col justify-between">
                  <span className="text-[10px] font-semibold text-slate-400">Enterprise NDR</span>
                  <div className="text-xl font-black text-slate-100 tracking-tight my-1">142%</div>
                  <span className="text-[9px] font-bold text-orange-400">▲ Top 1% Cohort</span>
                </div>

                <div className="rounded-lg bg-zinc-900 border border-border/80 p-3.5 flex flex-col justify-between">
                  <span className="text-[10px] font-semibold text-slate-400">Export Latency</span>
                  <div className="text-xl font-black text-slate-100 tracking-tight my-1">&lt; 0.8s</div>
                  <span className="text-[9px] font-bold text-cyan-400">Edge WebAssembly</span>
                </div>

                <div className="rounded-lg bg-zinc-900 border border-border/80 p-3.5 flex flex-col justify-between">
                  <span className="text-[10px] font-semibold text-slate-400">Layout Accuracy</span>
                  <div className="text-xl font-black text-slate-100 tracking-tight my-1">100%</div>
                  <span className="text-[9px] font-bold text-emerald-400">Zero Overlap</span>
                </div>
              </motion.div>
            )}

            {/* View B: Two Column */}
            {activeLayoutTab === 'split' && (
              <motion.div
                key="split"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
                className="grid grid-cols-1 sm:grid-cols-2 gap-4"
              >
                <div className="rounded-lg bg-zinc-900/90 border border-border/80 p-4 flex flex-col justify-between">
                  <span className="text-[10px] font-mono text-orange-400 font-bold uppercase tracking-wider">PILLAR 01</span>
                  <h4 className="text-sm font-bold text-slate-100 mt-1">Autonomous Typography Scales</h4>
                  <p className="text-xs text-slate-400 mt-1 font-medium leading-relaxed">
                    Headings auto-shrink to avoid multi-line overflow while preserving optimal reading contrast.
                  </p>
                </div>

                <div className="rounded-lg bg-zinc-900/90 border border-border/80 p-4 flex flex-col justify-between">
                  <span className="text-[10px] font-mono text-cyan-400 font-bold uppercase tracking-wider">PILLAR 02</span>
                  <h4 className="text-sm font-bold text-slate-100 mt-1">Deterministic Geometry</h4>
                  <p className="text-xs text-slate-400 mt-1 font-medium leading-relaxed">
                    Slide content calculates bounds mathematically. Zero awkward line wraps or clipping in presentations.
                  </p>
                </div>
              </motion.div>
            )}

            {/* View C: Highlight */}
            {activeLayoutTab === 'highlight' && (
              <motion.div
                key="highlight"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
                className="rounded-lg bg-zinc-900/90 border-l-4 border-l-orange-500 border border-border/80 p-4 sm:p-5 flex flex-col gap-2"
              >
                <p className="text-sm sm:text-base font-semibold text-slate-100 italic leading-snug">
                  "SlideOS replaced three disjointed slide tools across our product organization. We went from outline to polished executive deck in under three minutes."
                </p>
                <div className="flex items-center justify-between text-xs text-slate-400 font-medium pt-1 border-t border-white/5">
                  <span className="font-bold text-slate-300">VP of Engineering, Series-B Infrastructure</span>
                  <span className="text-[10px] font-mono text-orange-400">Verified Deployment</span>
                </div>
              </motion.div>
            )}

          </AnimatePresence>
        </div>
      </motion.div>

      {/* =========================================================================
          BENTO CARD 2: Native Vector PPTX & PDF Export Engine
         ========================================================================= */}
      <motion.div 
        whileHover={{ y: -4 }}
        transition={{ type: "spring", stiffness: 350, damping: 25 }}
        className="rounded-2xl border border-border/80 bg-card/60 backdrop-blur-md p-6 flex flex-col justify-between overflow-hidden relative group hover:border-cyan-500/50 transition-colors shadow-[0_20px_48px_-12px_rgba(0,0,0,0.35)]"
      >
        {/* Subtle background glow */}
        <div className="absolute -top-12 -right-12 w-44 h-44 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none group-hover:bg-cyan-500/15 transition-all" />

        <div className="relative z-10">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-400 bg-cyan-500/15 border border-cyan-500/30 px-2.5 py-1 rounded-full mb-3">
            <FileDown className="w-3 h-3" />
            <span>OpenXML Engine</span>
          </div>
          <h3 className="text-xl font-extrabold text-slate-100 tracking-tight">
            True Vector Export
          </h3>
          <p className="text-xs sm:text-sm text-slate-400 font-medium mt-1 leading-relaxed">
            Download genuine PowerPoint <code className="text-slate-300 font-mono">.pptx</code> files with editable text boxes, vector shapes, and print-ready PDFs.
          </p>
        </div>

        {/* Visual Downloadable File Badge Stack */}
        <div className="my-6 relative z-10 flex flex-col gap-2.5">
          <div className="rounded-xl bg-zinc-950 border border-white/10 p-3.5 flex items-center justify-between shadow-md">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-orange-500/20 border border-orange-500/40 text-orange-400 flex items-center justify-center font-bold font-mono text-xs shadow-xs">
                PPTX
              </div>
              <div>
                <div className="text-xs font-bold text-slate-200">Deck-Export-v2.pptx</div>
                <div className="text-[10px] text-slate-400 font-medium">1.4 MB · 12 Vector Slides</div>
              </div>
            </div>
            <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" />
              Ready
            </span>
          </div>

          <div className="rounded-xl bg-zinc-950/60 border border-white/5 p-3 flex items-center justify-between opacity-80">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-red-500/20 border border-red-500/30 text-red-400 flex items-center justify-center font-bold font-mono text-[10px]">
                PDF
              </div>
              <div>
                <div className="text-[11px] font-bold text-slate-300">Presentation-Print.pdf</div>
                <div className="text-[9px] text-slate-400">Vector 300 DPI · 16:9</div>
              </div>
            </div>
            <span className="text-[9px] font-mono text-slate-400">1-Click</span>
          </div>
        </div>

        <div className="text-[11px] text-slate-400 font-semibold flex items-center gap-1.5 relative z-10">
          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
          <span>Zero watermarks · No proprietary lock-in</span>
        </div>
      </motion.div>

      {/* =========================================================================
          BENTO CARD 3: Drag & Reorder Deck Sorter
         ========================================================================= */}
      <motion.div 
        whileHover={{ y: -4 }}
        transition={{ type: "spring", stiffness: 350, damping: 25 }}
        className="rounded-2xl border border-border/80 bg-card/60 backdrop-blur-md p-6 flex flex-col justify-between overflow-hidden relative group hover:border-emerald-500/50 transition-colors shadow-[0_20px_48px_-12px_rgba(0,0,0,0.35)]"
      >
        {/* Subtle background glow */}
        <div className="absolute -bottom-12 -left-12 w-44 h-44 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none group-hover:bg-emerald-500/15 transition-all" />

        <div className="relative z-10">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 rounded-full mb-3">
            <GripVertical className="w-3 h-3" />
            <span>Tactile Workspace</span>
          </div>
          <h3 className="text-xl font-extrabold text-slate-100 tracking-tight">
            Fluid Slide Reordering
          </h3>
          <p className="text-xs sm:text-sm text-slate-400 font-medium mt-1 leading-relaxed">
            Drag cards, re-sequence topics, or nudge elements. Full undo history with <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 border border-slate-700 text-[10px] font-mono text-slate-300">Ctrl+Z</kbd>.
          </p>
        </div>

        {/* Live Reorder Demo Cards */}
        <div className="my-5 relative z-10 flex flex-col gap-2">
          {slidesOrder.map((s, index) => (
            <motion.div
              key={s.id}
              layout
              transition={{ type: "spring", stiffness: 400, damping: 25 }}
              className="rounded-xl bg-zinc-950/90 border border-white/10 p-2.5 flex items-center justify-between shadow-xs group/item"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <GripVertical className="w-3.5 h-3.5 text-slate-500 group-hover/item:text-slate-300 transition-colors shrink-0" />
                <span className="font-mono text-xs font-bold text-orange-400 shrink-0">
                  {`0${index + 1}`}
                </span>
                <span className="text-xs font-semibold text-slate-200 truncate">
                  {s.title}
                </span>
              </div>
              <span className="text-[9px] font-mono font-bold text-slate-400 bg-white/5 px-2 py-0.5 rounded shrink-0">
                {s.tag}
              </span>
            </motion.div>
          ))}
        </div>

        {/* Interactive swap trigger */}
        <div className="flex items-center justify-between relative z-10 pt-1">
          <button
            onClick={handleSwapSlides}
            className="text-xs font-bold text-slate-300 hover:text-white bg-zinc-900 hover:bg-zinc-800 border border-border/80 px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-orange-400" />
            <span>Simulate Reorder</span>
          </button>
          <span className="text-[10px] font-mono text-slate-400">Debounced Autosave</span>
        </div>
      </motion.div>

      {/* =========================================================================
          BENTO CARD 4: Declarative Design Systems & Themes (Spans 2 columns on large)
         ========================================================================= */}
      <motion.div 
        whileHover={{ y: -4 }}
        transition={{ type: "spring", stiffness: 350, damping: 25 }}
        className="lg:col-span-2 rounded-2xl border border-border/80 bg-card/60 backdrop-blur-md p-6 sm:p-7 flex flex-col justify-between overflow-hidden relative group hover:border-purple-500/50 transition-colors shadow-[0_20px_48px_-12px_rgba(0,0,0,0.35)]"
      >
        {/* Subtle background glow */}
        <div className="absolute -bottom-16 -right-16 w-60 h-60 rounded-full bg-purple-500/10 blur-3xl pointer-events-none group-hover:bg-purple-500/15 transition-all" />

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-5 relative z-10">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-purple-400 bg-purple-500/15 border border-purple-500/30 px-2.5 py-1 rounded-full mb-2">
              <Palette className="w-3 h-3" />
              <span>Design Token Engine</span>
            </div>
            <h3 className="text-xl font-extrabold text-slate-100 tracking-tight">
              12 Curated Master Themes
            </h3>
            <p className="text-xs sm:text-sm text-slate-400 font-medium mt-1 max-w-md leading-relaxed">
              Every theme bundles matched font pairings, geometric card accents, and an AI briefing prompt for tonal alignment.
            </p>
          </div>

          {/* Theme Quick Selector Chips */}
          <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-center">
            {previewThemes.map((t) => {
              const isSelected = t.id === selectedThemeId;
              return (
                <button
                  key={t.id}
                  onClick={() => setSelectedThemeId(t.id)}
                  className={`text-xs font-bold px-3 py-1.5 rounded-xl border transition-all cursor-pointer flex items-center gap-1.5 ${
                    isSelected 
                      ? 'border-slate-400 bg-white/10 text-white shadow-xs' 
                      : 'border-border/60 text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                >
                  <span 
                    className="w-2.5 h-2.5 rounded-full border border-black/30" 
                    style={{ backgroundColor: t.colors.primary }} 
                  />
                  <span>{t.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Active Theme Details Preview Box */}
        <div className="w-full rounded-xl bg-zinc-950/90 border border-white/10 p-4 sm:p-5 relative z-10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div 
              className="w-12 h-12 rounded-xl flex items-center justify-center font-extrabold text-base text-white shadow-md border border-white/20"
              style={{
                background: `linear-gradient(135deg, ${currentPreviewTheme.colors.primary}, ${currentPreviewTheme.colors.accent})`
              }}
            >
              Aa
            </div>
            <div>
              <div className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <span>{currentPreviewTheme.name} Theme</span>
                <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded bg-white/10 text-slate-300">
                  {currentPreviewTheme.fontFamily.heading}
                </span>
              </div>
              <div className="text-xs text-slate-400 font-medium mt-0.5">
                Body font: {currentPreviewTheme.fontFamily.body} · Mode: {currentPreviewTheme.mode}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono text-slate-500 uppercase">Palette:</span>
            <div className="flex items-center -space-x-1.5">
              <span 
                className="w-6 h-6 rounded-full border border-black/40 shadow-xs" 
                style={{ backgroundColor: currentPreviewTheme.colors.primary }}
                title={`Primary: ${currentPreviewTheme.colors.primary}`}
              />
              <span 
                className="w-6 h-6 rounded-full border border-black/40 shadow-xs" 
                style={{ backgroundColor: currentPreviewTheme.colors.accent }}
                title={`Accent: ${currentPreviewTheme.colors.accent}`}
              />
              <span 
                className="w-6 h-6 rounded-full border border-black/40 shadow-xs" 
                style={{ backgroundColor: currentPreviewTheme.colors.background }}
                title={`Background: ${currentPreviewTheme.colors.background}`}
              />
            </div>
          </div>
        </div>
      </motion.div>

    </div>
  );
}
