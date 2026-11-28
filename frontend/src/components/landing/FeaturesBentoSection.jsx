import { useState, useMemo } from 'react';
import { Check, FileDown, Layers, Palette } from 'lucide-react';
import { themes } from '../../utils/themes';
import { RevealBlock, RevealGroup, RevealItem } from './ScrollReveal';

const EXPORT_FORMATS = [
  {
    tag: 'PPTX',
    title: 'Editable PowerPoint deck',
    detail: 'Native OpenXML text boxes and shapes via pptxgenjs',
  },
  {
    tag: 'PDF',
    title: '16:9 print-ready PDF',
    detail: '13.333in × 7.5in landscape sheets with one slide per page',
  },
  {
    tag: 'URL',
    title: 'Read-only share link',
    detail: 'Public viewer route (/share/:id) with no sign-in wall',
  },
];

const STUDIO_SURFACES = [
  {
    title: 'Outline Editor',
    detail: 'Edit headings and bullets rapidly while the layout engine handles spacing.',
  },
  {
    title: 'Visual Canvas',
    detail: 'Drag blocks, swap fonts and slide fills, generate images, and add speaker notes.',
  },
  {
    title: 'Undo & Autosave',
    detail: 'Full Ctrl+Z history paired with 1.8s debounced local and cloud saves.',
  },
];

export default function FeaturesBentoSection() {
  const [selectedThemeId, setSelectedThemeId] = useState('terra');

  const activeTheme = useMemo(
    () => themes.find((t) => t.id === selectedThemeId) || themes[0],
    [selectedThemeId]
  );

  return (
    <section
      id="capabilities"
      className="border-t border-border bg-background py-20 sm:py-28 px-5 sm:px-6"
    >
      <div className="max-w-6xl mx-auto">
        <RevealBlock className="max-w-xl mb-12">
          <h2
            className="text-4xl sm:text-5xl font-normal tracking-[-0.02em] text-foreground leading-[1.04]"
            style={{ fontFamily: "'Instrument Serif', Georgia, serif" }}
          >
            Built for editing,{' '}
            <em className="italic text-orange-500 font-normal">not just prompting.</em>
          </h2>
          <p className="mt-3.5 text-sm sm:text-[15px] text-neutral-400 leading-relaxed">
            Every surface shares one layout model — from first draft to final PowerPoint file.
          </p>
        </RevealBlock>

        <RevealGroup stagger={0.12} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Block 1: Full-width Clean Design Systems Index */}
          <RevealItem className="lg:col-span-12">
            <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 flex flex-col gap-6">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-2 text-xs font-medium text-orange-400 mb-2">
                    <Palette className="w-3.5 h-3.5" />
                    <span>12 Design Systems</span>
                  </div>
                  <h3 className="text-xl font-semibold text-foreground tracking-tight">
                    Curated palettes &amp; typographic pairings
                  </h3>
                  <p className="text-sm text-neutral-400 mt-1.5 leading-relaxed max-w-2xl">
                    Select any SlideOS theme to inspect its pairing and color mood — synced across
                    browser slides and exported PowerPoint masters.
                  </p>
                </div>

                <div className="text-left md:text-right shrink-0">
                  <div className="text-sm font-semibold text-foreground">
                    {activeTheme.name}
                  </div>
                  <div className="text-xs text-neutral-400 mt-0.5">
                    {activeTheme.fontFamily.heading} + {activeTheme.fontFamily.body} ·{' '}
                    {activeTheme.category}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
                {themes.map((t) => {
                  const isSelected = t.id === selectedThemeId;
                  const swatchColor = t.id === 'noir' ? t.colors.accent : t.colors.primary;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedThemeId(t.id)}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#2c2c2c] border-orange-500/70 text-white'
                          : 'bg-[#181818] border-border text-neutral-400 hover:text-neutral-200 hover:border-neutral-600'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-white/20"
                        style={{ backgroundColor: swatchColor }}
                      />
                      <span>{t.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </RevealItem>

          {/* Block 2: Native Exports */}
          <RevealItem className="lg:col-span-6">
            <div className="h-full rounded-2xl border border-border bg-card p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-medium text-orange-400 mb-2">
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Portable Output</span>
                </div>
                <h3 className="text-xl font-semibold text-foreground tracking-tight">
                  Export editable .pptx, PDF, or links
                </h3>
              </div>

              <div className="divide-y divide-border border-t border-border">
                {EXPORT_FORMATS.map((fmt) => (
                  <div key={fmt.tag} className="py-3.5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span className="text-[11px] font-semibold tracking-wide text-orange-400 w-10 shrink-0">
                        {fmt.tag}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-neutral-100">{fmt.title}</div>
                        <div className="text-xs text-neutral-400 mt-0.5">{fmt.detail}</div>
                      </div>
                    </div>
                    <Check className="w-4 h-4 text-neutral-500 shrink-0" />
                  </div>
                ))}
              </div>
            </div>
          </RevealItem>

          {/* Block 3: Dual Editing Surfaces */}
          <RevealItem className="lg:col-span-6">
            <div className="h-full rounded-2xl border border-border bg-card p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-medium text-orange-400 mb-2">
                  <Layers className="w-3.5 h-3.5" />
                  <span>Two Synced Editors</span>
                </div>
                <h3 className="text-xl font-semibold text-foreground tracking-tight">
                  Draft in Outline, refine in Canvas
                </h3>
              </div>

              <div className="divide-y divide-border border-t border-border">
                {STUDIO_SURFACES.map((surface) => (
                  <div key={surface.title} className="py-3.5">
                    <div className="text-sm font-medium text-neutral-100">{surface.title}</div>
                    <div className="text-xs text-neutral-400 mt-0.5 leading-relaxed">
                      {surface.detail}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </RevealItem>
        </RevealGroup>
      </div>
    </section>
  );
}
