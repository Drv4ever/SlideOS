import { motion } from "framer-motion";
import {
  Palette,
  Type,
  Play,
  ArrowRight,
  LayoutTemplate,
  Check,
  Zap,
  ArrowUpRight
} from "lucide-react";
import { themes } from "../utils/themes";
import { DECK_TEMPLATES } from "../utils/deckTemplates";
import StageshowBentoGrid from "./StageshowBentoGrid";

// High-craft 3D spring scroll-reveal wrapper
function Reveal({ children, delay = 0, className }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 32, scale: 0.97, rotateX: 6 }}
      whileInView={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ 
        type: "spring", 
        stiffness: 260, 
        damping: 24, 
        delay,
        mass: 0.8
      }}
      style={{ transformPerspective: 1000, transformOrigin: "center bottom" }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

function SectionHeading({ kicker, title, sub }) {
  return (
    <Reveal className="flex flex-col items-center text-center gap-3 mb-10 md:mb-14">
      <span className="inline-flex items-center gap-2 bg-orange-500/15 border border-orange-500/30 text-orange-400 rounded-full py-1.5 px-4 text-[10px] font-bold uppercase tracking-wider shadow-2xs">
        <span className="w-1.5 h-1.5 rounded-full bg-orange-400" />
        {kicker}
      </span>
      <h2 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-slate-100 leading-[1.12] max-w-2xl">
        {title}
      </h2>
      {sub && (
        <p className="text-sm sm:text-base text-slate-400 font-medium leading-relaxed max-w-xl">
          {sub}
        </p>
      )}
    </Reveal>
  );
}

// 2. How it works — three concrete steps.
const STEPS = [
  {
    n: "01",
    icon: Type,
    title: "Describe your thesis",
    body: "Enter a prompt, lecture summary, or key thesis points. SlideOS drafts slide flow, headings, and supporting bullet hierarchy in seconds.",
  },
  {
    n: "02",
    icon: Palette,
    title: "Select your theme brief",
    body: "Choose from 12 curated typography & color systems. Every theme guides font weights, line rhythm, and card structures.",
  },
  {
    n: "03",
    icon: Play,
    title: "Present, remix & export",
    body: "Fine-tune in the workspace, drag to reorder, present full-screen, or export true vector PPTX files with zero watermark.",
  },
];

// 3. Real theme marquee — pulled straight from the theme catalog.
const THEME_CHIPS = [...themes, ...themes];

export default function LandingScrollSections({ onGetStarted }) {
  return (
    <div className="relative z-10 w-full bg-background select-none">
      {/* Marquee keyframes + edge fades */}
      <style>{`
        @keyframes slideos-marquee {
          from { transform: translateX(0); }
          to   { transform: translateX(-50%); }
        }
        .slideos-marquee-track {
          display: flex;
          gap: 12px;
          width: max-content;
          animation: slideos-marquee 34s linear infinite;
        }
        .slideos-marquee-track:hover {
          animation-play-state: paused;
        }
      `}</style>

      {/* =====================================================================
          1. Interactive Stageshow Bento Showcase
         ===================================================================== */}
      <section className="w-full max-w-6xl mx-auto px-6 py-20 md:py-28">
        <SectionHeading
          kicker="Architecture & Craft"
          title="Engineered for high-stakes presentations"
          sub="Declarative layout geometry, genuine vector OpenXML exports, and fluid manipulation. Engineered with precision."
        />

        <Reveal>
          <StageshowBentoGrid onExploreWorkspace={onGetStarted} />
        </Reveal>
      </section>

      {/* =====================================================================
          2. How It Works - Three Clean Steps with Interactive Hover Depth
         ===================================================================== */}
      <section className="w-full border-t border-border/70 bg-[#121418]/60">
        <div className="w-full max-w-6xl mx-auto px-6 py-20 md:py-28">
          <SectionHeading
            kicker="Workflow"
            title="Three steps. Zero friction."
            sub="No blank page paralysis, no login barriers. Describe, style, and deliver."
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {STEPS.map((s, i) => (
              <Reveal key={s.n} delay={i * 0.12}>
                <motion.div 
                  whileHover={{ y: -5, scale: 1.015 }}
                  transition={{ type: "spring", stiffness: 350, damping: 20 }}
                  className="relative h-full rounded-2xl border border-border/80 bg-zinc-950/70 p-6 flex flex-col justify-between hover:border-orange-500/40 hover:shadow-[0_20px_48px_-12px_rgba(234,88,12,0.15)] transition-all shadow-xs group cursor-default"
                >
                  <div className="flex items-center justify-between mb-4">
                    <span className="font-mono text-4xl font-extrabold text-transparent bg-clip-text bg-gradient-to-br from-orange-400 to-orange-600/40">
                      {s.n}
                    </span>
                    <div className="w-10 h-10 rounded-xl bg-orange-500/10 border border-orange-500/20 text-orange-400 flex items-center justify-center group-hover:scale-110 transition-transform">
                      <s.icon className="w-4 h-4" />
                    </div>
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-100 mb-2">{s.title}</h3>
                    <p className="text-sm text-slate-400 font-medium leading-relaxed">
                      {s.body}
                    </p>
                  </div>
                </motion.div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          3. Real Theme Shelf Marquee
         ===================================================================== */}
      <section className="w-full border-t border-border/70 py-16 md:py-24 overflow-hidden">
        <Reveal className="flex flex-col items-center text-center gap-3 mb-10 px-6">
          <span className="inline-flex items-center gap-2 bg-orange-500/15 border border-orange-500/30 text-orange-400 rounded-full py-1.5 px-4 text-[10px] font-bold uppercase tracking-wider">
            <Palette className="w-3 h-3" />
            The theme shelf
          </span>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-slate-100">
            Twelve bespoke design systems
          </h2>
          <p className="text-sm text-slate-400 font-medium max-w-md">
            Each theme ships with its own palette, heading & body font pairing, and visual ruleset.
          </p>
        </Reveal>

        <div className="relative">
          <div className="absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-background to-transparent z-10 pointer-events-none" />
          <div className="absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-background to-transparent z-10 pointer-events-none" />

          <div className="slideos-marquee-track">
            {THEME_CHIPS.map((t, i) => (
              <div
                key={`${t.id}-${i}`}
                className="flex items-center gap-3.5 rounded-2xl border border-border/80 bg-zinc-950/80 backdrop-blur-sm px-5 py-3.5 min-w-[220px] select-none hover:border-slate-500 transition-colors"
              >
                <div className="flex -space-x-1.5">
                  <span
                    className="w-4 h-4 rounded-full border border-black/30 shadow-xs"
                    style={{ backgroundColor: t.colors.primary }}
                  />
                  <span
                    className="w-4 h-4 rounded-full border border-black/30 shadow-xs"
                    style={{ backgroundColor: t.colors.accent }}
                  />
                </div>
                <div className="text-left min-w-0">
                  <div className="text-xs font-bold text-slate-100 truncate">
                    {t.name}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono truncate">
                    {t.fontFamily.heading}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          4. Instant Seeded Templates Strip
         ===================================================================== */}
      <section className="w-full border-t border-border/70 bg-[#121418]/60">
        <div className="w-full max-w-6xl mx-auto px-6 py-20 md:py-24">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-10">
            <Reveal className="flex flex-col items-start text-left gap-2">
              <span className="inline-flex items-center gap-2 bg-orange-500/15 border border-orange-500/30 text-orange-400 rounded-full py-1.5 px-4 text-[10px] font-bold uppercase tracking-wider w-fit">
                <LayoutTemplate className="w-3 h-3" />
                Instant templates
              </span>
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-slate-100">
                Kickstart from a finished deck
              </h2>
              <p className="text-sm text-slate-400 font-medium max-w-md text-left">
                Production-ready structures — zero waiting. Open, customize, and present immediately.
              </p>
            </Reveal>

            <button
              onClick={onGetStarted}
              className="text-xs font-bold text-orange-400 hover:text-orange-300 flex items-center gap-1.5 self-start md:self-end hover:underline cursor-pointer"
            >
              <span>Explore all templates</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
            {DECK_TEMPLATES.slice(0, 6).map((tpl, i) => {
              const tTheme = themes.find((t) => t.id === tpl.themeId);
              return (
                <Reveal key={tpl.id} delay={(i % 3) * 0.08}>
                  <motion.div 
                    whileHover={{ y: -5, scale: 1.015 }}
                    transition={{ type: "spring", stiffness: 320, damping: 20 }}
                    onClick={onGetStarted}
                    className="group h-full rounded-2xl border border-border/80 bg-zinc-950/70 hover:border-orange-500/40 hover:shadow-[0_20px_48px_-12px_rgba(234,88,12,0.18)] transition-all p-5 flex flex-col gap-3 cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-lg border border-border text-slate-400 uppercase tracking-wider bg-white/5">
                        {tpl.category}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        {tpl.slides.length} slides
                      </span>
                    </div>
                    <div className="aspect-video rounded-lg border border-white/10 overflow-hidden relative group-hover:scale-[1.02] transition-transform">
                      <div
                        className="absolute inset-0"
                        style={{
                          background: `linear-gradient(135deg, ${tTheme?.colors.primary || "#f97316"}, ${tTheme?.colors.accent || "#fb923c"})`,
                          opacity: 0.35,
                        }}
                      />
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-black/40 text-white backdrop-blur-sm border border-white/10">
                          {tpl.name}
                        </span>
                      </div>
                    </div>
                    <h3 className="text-sm font-bold text-slate-100 line-clamp-1 group-hover:text-orange-400 transition-colors">
                      {tpl.name}
                    </h3>
                    <p className="text-xs text-slate-400 font-medium leading-relaxed line-clamp-2">
                      {tpl.description}
                    </p>
                  </motion.div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          5. Final Call-to-Action with 3D Spring Reveal
         ===================================================================== */}
      <section className="w-full border-t border-border/70">
        <div className="w-full max-w-6xl mx-auto px-6 py-20 md:py-28">
          <motion.div 
            initial={{ opacity: 0, scale: 0.94, y: 30 }}
            whileInView={{ opacity: 1, scale: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ type: "spring", stiffness: 220, damping: 24 }}
            className="relative rounded-3xl border border-orange-500/30 bg-gradient-to-br from-orange-500/10 via-[#16181d] to-cyan-500/10 overflow-hidden p-10 md:p-16 text-center shadow-[0_24px_80px_rgba(0,0,0,0.4)]"
          >
            <div className="absolute -top-24 -left-24 w-72 h-72 bg-orange-500/15 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute -bottom-24 -right-24 w-80 h-80 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

            <div className="relative flex flex-col items-center gap-6">
              <div className="w-12 h-12 rounded-2xl bg-orange-500/20 border border-orange-500/30 text-orange-400 flex items-center justify-center shadow-xs">
                <Zap className="w-6 h-6" />
              </div>
              <h2 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-slate-100 leading-[1.12] max-w-2xl">
                Your next deck is{' '}
                <span className="font-cursive text-orange-500 font-medium lowercase text-[1.15em] relative inline-block pr-1">
                  one sentence
                </span>{' '}
                away
              </h2>
              <p className="text-sm sm:text-base text-slate-400 font-medium leading-relaxed max-w-lg">
                No sign-up wall. Type your topic and watch SlideOS generate, style, and polish your entire presentation.
              </p>
              <button
                onClick={onGetStarted}
                className="group inline-flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold px-7 py-3.5 rounded-xl transition-all cursor-pointer shadow-[0_16px_40px_-12px_rgba(234,88,12,0.45)] border-t border-white/20 border-x border-white/10 active:scale-95"
              >
                <span>Start building free</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
              </button>

              <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-slate-400 text-xs font-semibold">
                <span className="flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-orange-500" />
                  Free to start
                </span>
                <span className="flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-orange-500" />
                  PPTX + PDF export
                </span>
                <span className="flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-orange-500" />
                  Shareable links
                </span>
              </div>
            </div>
          </motion.div>
        </div>
      </section>
    </div>
  );
}
