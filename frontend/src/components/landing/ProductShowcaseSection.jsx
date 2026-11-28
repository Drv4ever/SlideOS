import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { RevealBlock, RevealGroup, RevealItem } from './ScrollReveal';

const LAYOUT_ARCHETYPES = [
  {
    key: 'title-slide · section-divider',
    title: 'Title & Section Dividers',
    detail: 'Opening cover frames and full-bleed chapter transitions that establish deck rhythm.',
  },
  {
    key: 'two-column · comparison',
    title: 'Two-Column & Comparison',
    detail: 'Balanced side-by-side contrasts for before/after analysis, pros/cons, and tradeoffs.',
  },
  {
    key: 'stat-grid · big-stat',
    title: 'Stat Grid & Big Stat',
    detail: 'High-impact numeric callouts with automatic box sizing so figures never clip.',
  },
  {
    key: 'timeline · agenda · modern',
    title: 'Timeline, Agenda & Card Pillars',
    detail: 'Sequential roadmaps, numbered meeting agendas, and multi-pillar visual cards.',
  },
];

export default function ProductShowcaseSection() {
  const navigate = useNavigate();

  return (
    <section
      id="product"
      className="border-t border-border bg-[#151515] py-20 sm:py-28 px-5 sm:px-6"
    >
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
        {/* Left Editorial Summary */}
        <RevealBlock className="lg:col-span-5 flex flex-col gap-5">
          <h2
            className="text-4xl sm:text-5xl font-normal tracking-[-0.02em] text-foreground leading-[1.04]"
            style={{ fontFamily: "'Instrument Serif', Georgia, serif" }}
          >
            One outline,{' '}
            <em className="italic text-orange-500 font-normal">twelve layouts.</em>
          </h2>
          <p className="text-sm sm:text-[15px] text-neutral-400 leading-relaxed max-w-md">
            Rather than forcing ideas into static templates, SlideOS computes explicit
            OpenXML coordinates for every slide — keeping the browser canvas, present mode,
            and PowerPoint export identical.
          </p>

          <button
            type="button"
            onClick={() => navigate('/create?engine=outline')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-400 hover:text-orange-300 transition-colors cursor-pointer w-fit mt-1"
          >
            <span>Open Outline Planner</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </RevealBlock>

        {/* Right Clean Hairline Spec List — Revealed Row by Row */}
        <RevealGroup
          stagger={0.11}
          delayChildren={0.1}
          className="lg:col-span-7 divide-y divide-border border-y border-border"
        >
          {LAYOUT_ARCHETYPES.map((item, idx) => (
            <RevealItem key={item.title}>
              <div className="py-5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 sm:gap-8">
                <div className="flex items-baseline gap-4 min-w-0">
                  <span className="text-xs font-medium tabular-nums text-orange-400 shrink-0">
                    0{idx + 1}
                  </span>
                  <div>
                    <h3 className="text-base font-semibold text-foreground">
                      {item.title}
                    </h3>
                    <p className="text-sm text-neutral-400 mt-1 leading-relaxed">
                      {item.detail}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-medium text-neutral-500 shrink-0 sm:text-right pl-8 sm:pl-0">
                  {item.key}
                </span>
              </div>
            </RevealItem>
          ))}
        </RevealGroup>
      </div>
    </section>
  );
}
