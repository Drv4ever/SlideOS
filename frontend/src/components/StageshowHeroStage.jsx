import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Play, 
  Pause, 
  Maximize2, 
  TrendingUp, 
  Layers, 
  Cpu, 
  CheckCircle2, 
  Sparkles,
  Columns,
  LayoutGrid,
  ChevronRight,
  ArrowUpRight
} from 'lucide-react';

const DEMO_THEMES = {
  sunset: {
    id: 'sunset',
    name: 'Sunset Orange',
    primary: '#f97316',
    secondary: '#fb923c',
    canvasBg: 'bg-zinc-900',
    cardBg: 'bg-zinc-800/80',
    cardBorder: 'border-zinc-700/60',
    accentText: 'text-orange-400',
    accentBg: 'bg-orange-500/15',
    accentBorder: 'border-orange-500/30',
    gradientText: 'from-orange-400 via-amber-300 to-orange-500',
    pillRing: 'ring-orange-500'
  },
  cosmos: {
    id: 'cosmos',
    name: 'Cosmos Blue',
    primary: '#06b6d4',
    secondary: '#3b82f6',
    canvasBg: 'bg-[#0b1329]',
    cardBg: 'bg-[#131d3d]/80',
    cardBorder: 'border-cyan-500/30',
    accentText: 'text-cyan-400',
    accentBg: 'bg-cyan-500/15',
    accentBorder: 'border-cyan-500/30',
    gradientText: 'from-cyan-300 via-sky-200 to-blue-400',
    pillRing: 'ring-cyan-500'
  },
  emerald: {
    id: 'emerald',
    name: 'Emerald Noir',
    primary: '#10b981',
    secondary: '#34d399',
    canvasBg: 'bg-[#0f1715]',
    cardBg: 'bg-[#182622]/80',
    cardBorder: 'border-emerald-500/30',
    accentText: 'text-emerald-400',
    accentBg: 'bg-emerald-500/15',
    accentBorder: 'border-emerald-500/30',
    gradientText: 'from-emerald-300 via-teal-200 to-emerald-400',
    pillRing: 'ring-emerald-500'
  }
};

const SLIDES = [
  {
    id: 1,
    tag: 'GROWTH & TRACTION',
    title: 'Scaling from Seed to Hyper-Retention',
    subtitle: 'Compound expansion metrics across 24,000+ active enterprise teams.',
    layout: 'metrics',
    stats: [
      { label: 'Net Dollar Retention', value: '142%', delta: '+28% YoY', icon: TrendingUp },
      { label: 'Decks Compiled / Mo', value: '280k', delta: '4.8x velocity', icon: Layers },
      { label: 'Render Latency SLA', value: '< 1.2s', delta: '99.98% uptime', icon: Cpu }
    ],
    highlight: 'Enterprise adoption grew 3.4x faster after switching to declarative design tokens.'
  },
  {
    id: 2,
    tag: 'PLATFORM ARCHITECTURE',
    title: 'Zero-Latency Vector Compilation',
    subtitle: 'A single declarative schema compiles into web canvas, native PPTX, and print-ready PDF.',
    layout: 'architecture',
    pillars: [
      { step: '01', title: 'Content Ingress', desc: 'LLM structures dense outlines into semantic slide models.' },
      { step: '02', title: 'Layout Engine', desc: 'Deterministic auto-balancing of whitespace and line-heights.' },
      { step: '03', title: 'Vector Pipeline', desc: 'Direct output to native OpenXML presentation format.' }
    ],
    highlight: 'Zero round-trips to cloud rendering servers. 100% vector fidelity.'
  },
  {
    id: 3,
    tag: 'UNIT ECONOMICS',
    title: 'Capital Efficient Viral Distribution',
    subtitle: 'Shared read-only viewer links drive 38% organic peer signups.',
    layout: 'columns',
    stats: [
      { label: 'LTV to CAC Ratio', value: '5.8x', delta: 'Top 5% SaaS', icon: CheckCircle2 },
      { label: 'Gross Margin', value: '84%', delta: 'Edge compute', icon: TrendingUp },
      { label: 'Payback Velocity', value: '< 4.2 mo', delta: 'Self-serve funnels', icon: ArrowUpRight }
    ],
    highlight: 'Built for speed: users create complete decks in under 60 seconds.'
  }
];

export default function StageshowHeroStage({ onOpenWorkspace }) {
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [currentThemeKey, setCurrentThemeKey] = useState('sunset');
  const [isAutoPlay, setIsAutoPlay] = useState(true);
  const [activeLayout, setActiveLayout] = useState('auto'); // 'auto' | 'grid' | 'split'

  const activeTheme = DEMO_THEMES[currentThemeKey];
  const activeSlide = SLIDES[activeSlideIndex];

  // Auto-play timer with pause on interaction
  useEffect(() => {
    if (!isAutoPlay) return;
    const timer = setInterval(() => {
      setActiveSlideIndex((prev) => (prev + 1) % SLIDES.length);
    }, 4600);
    return () => clearInterval(timer);
  }, [isAutoPlay]);

  return (
    <div className="w-full max-w-2xl mx-auto flex flex-col gap-3 select-none">
      
      {/* 1. Realistic Application Window Chassis */}
      <div className="w-full rounded-2xl border border-border/80 bg-[#16181d] shadow-[0_32px_80px_rgba(0,0,0,0.55),0_1px_0_rgba(255,255,255,0.08)_inset] overflow-hidden flex flex-col transition-all">
        
        {/* Window Chrome Titlebar */}
        <div className="h-10 px-4 bg-[#121418] border-b border-border/60 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500/70 border border-red-600/40" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500/70 border border-amber-600/40" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/70 border border-emerald-600/40" />
            </div>
            <div className="h-3.5 w-px bg-border/60 mx-1 hidden sm:block" />
            <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
              <span className="text-slate-300 font-bold">SlideOS</span>
              <span className="text-slate-600">/</span>
              <span className="truncate max-w-[150px] text-slate-300">Q3-Growth-Master.deck</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Autosaved
            </span>

            <button 
              onClick={onOpenWorkspace}
              title="Open full workspace editor"
              className="text-slate-400 hover:text-slate-200 text-[11px] font-semibold flex items-center gap-1 px-2 py-0.5 rounded hover:bg-white/5 transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3 h-3" />
              <span className="hidden sm:inline">Editor</span>
            </button>
          </div>
        </div>

        {/* Studio Workspace Body: Left Rail + Main Canvas */}
        <div className="flex flex-row min-h-[300px] sm:min-h-[360px] relative">
          
          {/* Left Thumbnails Rail */}
          <div className="w-20 sm:w-24 bg-[#111317] border-r border-border/60 p-2 sm:p-2.5 flex flex-col gap-2.5 shrink-0">
            <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400 px-1">
              Slides ({SLIDES.length})
            </div>

            {SLIDES.map((slide, idx) => {
              const isSelected = idx === activeSlideIndex;
              return (
                <button
                  key={slide.id}
                  onClick={() => {
                    setActiveSlideIndex(idx);
                    setIsAutoPlay(false);
                  }}
                  className={`group relative text-left rounded-lg p-1.5 transition-all cursor-pointer border ${
                    isSelected 
                      ? 'border-orange-500/80 bg-orange-500/10 shadow-xs' 
                      : 'border-border/40 bg-zinc-900/60 hover:border-slate-600 hover:bg-zinc-800/50'
                  }`}
                >
                  <div className="flex items-center justify-between text-[8px] font-mono font-bold mb-1">
                    <span className={isSelected ? 'text-orange-400' : 'text-slate-400'}>
                      0{slide.id}
                    </span>
                    {isSelected && (
                      <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
                    )}
                  </div>
                  
                  {/* Thumbnail mini slide mockup */}
                  <div className="w-full aspect-video rounded bg-zinc-950/80 border border-white/5 p-1 flex flex-col justify-between overflow-hidden">
                    <div className="w-3/4 h-1 rounded-xs bg-slate-300/40" />
                    <div className="grid grid-cols-2 gap-0.5">
                      <div className="h-2 rounded-2xs bg-white/10" />
                      <div className="h-2 rounded-2xs bg-white/10" />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Main 16:9 Canvas Stage */}
          <div className="flex-1 p-3 sm:p-5 flex flex-col justify-between bg-zinc-950 relative overflow-hidden">
            
            {/* Ambient slide canvas glow according to active theme */}
            <div 
              className="absolute -top-16 -right-16 w-56 h-56 rounded-full blur-3xl opacity-20 pointer-events-none transition-colors duration-700"
              style={{ backgroundColor: activeTheme.primary }}
            />

            {/* The Live Rendered Slide */}
            <AnimatePresence mode="wait">
              <motion.div
                key={`${activeSlide.id}-${currentThemeKey}`}
                initial={{ opacity: 0, scale: 0.98, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98, y: -6 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className={`w-full aspect-video ${activeTheme.canvasBg} rounded-xl border border-white/10 p-4 sm:p-6 flex flex-col justify-between relative shadow-xl overflow-hidden transition-colors duration-500`}
              >
                {/* Master Slide Decorative Accent Strip */}
                <div 
                  className="absolute top-0 left-0 right-0 h-1 transition-all duration-500"
                  style={{ background: `linear-gradient(90deg, ${activeTheme.primary}, ${activeTheme.secondary})` }}
                />

                {/* Slide Top Metadata */}
                <div className="flex items-center justify-between relative z-10">
                  <span className={`text-[9px] font-mono font-bold tracking-widest uppercase px-2 py-0.5 rounded-full border ${activeTheme.accentBg} ${activeTheme.accentBorder} ${activeTheme.accentText}`}>
                    {activeSlide.tag}
                  </span>
                  <span className="text-[9px] font-mono text-slate-400 font-bold">
                    SLIDE 0{activeSlide.id} / 0{SLIDES.length}
                  </span>
                </div>

                {/* Slide Core Content */}
                <div className="relative z-10 my-auto py-2">
                  <h3 className="text-base sm:text-xl font-extrabold text-slate-100 tracking-tight leading-snug">
                    {activeSlide.title}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-400 mt-1 max-w-lg font-medium leading-relaxed">
                    {activeSlide.subtitle}
                  </p>

                  {/* Dynamic Layout Representation */}
                  {activeSlide.layout === 'metrics' && (
                    <div className="grid grid-cols-3 gap-2 sm:gap-3 mt-3 sm:mt-4">
                      {activeSlide.stats.map((stat, i) => (
                        <div 
                          key={i} 
                          className={`rounded-lg ${activeTheme.cardBg} border ${activeTheme.cardBorder} p-2 sm:p-2.5 flex flex-col justify-between backdrop-blur-xs`}
                        >
                          <span className="text-[9px] text-slate-400 font-medium truncate">
                            {stat.label}
                          </span>
                          <div className="text-sm sm:text-lg font-black text-slate-100 tracking-tight mt-0.5">
                            {stat.value}
                          </div>
                          <span className={`text-[8px] font-bold ${activeTheme.accentText} mt-0.5 flex items-center gap-0.5`}>
                            {stat.delta}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeSlide.layout === 'architecture' && (
                    <div className="grid grid-cols-3 gap-2 sm:gap-2.5 mt-3 sm:mt-4">
                      {activeSlide.pillars.map((pillar, i) => (
                        <div 
                          key={i} 
                          className={`rounded-lg ${activeTheme.cardBg} border ${activeTheme.cardBorder} p-2 sm:p-2.5 flex flex-col gap-1 backdrop-blur-xs`}
                        >
                          <span className={`text-[9px] font-mono font-bold ${activeTheme.accentText}`}>
                            {pillar.step}
                          </span>
                          <span className="text-[11px] font-bold text-slate-200 leading-tight">
                            {pillar.title}
                          </span>
                          <span className="text-[9px] text-slate-400 leading-normal line-clamp-2">
                            {pillar.desc}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeSlide.layout === 'columns' && (
                    <div className="grid grid-cols-3 gap-2 sm:gap-3 mt-3 sm:mt-4">
                      {activeSlide.stats.map((stat, i) => (
                        <div 
                          key={i} 
                          className={`rounded-lg ${activeTheme.cardBg} border ${activeTheme.cardBorder} p-2 sm:p-2.5 flex flex-col justify-between backdrop-blur-xs`}
                        >
                          <span className="text-[9px] text-slate-400 font-medium truncate">
                            {stat.label}
                          </span>
                          <div className="text-sm sm:text-lg font-black text-slate-100 tracking-tight mt-0.5">
                            {stat.value}
                          </div>
                          <span className={`text-[8px] font-bold ${activeTheme.accentText} mt-0.5`}>
                            {stat.delta}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Slide Bottom Bar */}
                <div className="flex items-center justify-between border-t border-white/10 pt-2 relative z-10 text-[9px] text-slate-400 font-medium">
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                    <span>SlideOS Declarative Layout</span>
                  </div>
                  <span className="font-mono text-slate-400">16:9 Widescreen</span>
                </div>
              </motion.div>
            </AnimatePresence>

          </div>
        </div>

        {/* 2. Tactile Interactive Control Dock at Bottom */}
        <div className="px-3 sm:px-4 py-2.5 bg-[#121418] border-t border-border/60 flex flex-wrap items-center justify-between gap-2">
          
          {/* Live Theme Palette Switcher */}
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider hidden sm:inline mr-1">
              Theme:
            </span>
            {Object.values(DEMO_THEMES).map((t) => {
              const isCurrent = t.id === currentThemeKey;
              return (
                <button
                  key={t.id}
                  onClick={() => {
                    setCurrentThemeKey(t.id);
                    setIsAutoPlay(false);
                  }}
                  className={`text-[10px] font-bold px-2 py-1 rounded-lg border transition-all cursor-pointer flex items-center gap-1.5 ${
                    isCurrent 
                      ? 'border-slate-500 bg-white/10 text-white shadow-xs' 
                      : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                >
                  <span 
                    className="w-2.5 h-2.5 rounded-full border border-black/30" 
                    style={{ backgroundColor: t.primary }} 
                  />
                  <span>{t.name.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>

          {/* Autoplay / Manual Controls */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsAutoPlay(!isAutoPlay)}
              className="text-[10px] font-semibold text-slate-400 hover:text-slate-200 flex items-center gap-1 px-2 py-1 rounded-md border border-border/60 hover:bg-white/5 transition-all cursor-pointer"
            >
              {isAutoPlay ? (
                <>
                  <Pause className="w-3 h-3 text-orange-400" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3 text-emerald-400" />
                  <span>Play</span>
                </>
              )}
            </button>

            <button
              onClick={() => {
                setActiveSlideIndex((prev) => (prev + 1) % SLIDES.length);
                setIsAutoPlay(false);
              }}
              className="text-[10px] font-bold bg-orange-500/15 hover:bg-orange-500/25 text-orange-400 border border-orange-500/30 px-2.5 py-1 rounded-md transition-all cursor-pointer flex items-center gap-1"
            >
              <span>Next Slide</span>
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>

        </div>

      </div>

      {/* Under-stage micro metadata */}
      <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 px-2">
        <span className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
          Interactive stageshow preview — click slides or themes to test
        </span>
        <span className="font-mono text-[10px] text-slate-400">Zero AI Slop Guaranteed</span>
      </div>

    </div>
  );
}
