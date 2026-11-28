import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { DECK_TEMPLATES, templateToDeck } from '../../utils/deckTemplates';
import { themes } from '../../utils/themes';
import { savePresentation } from '../../services/presentationService';
import { RevealBlock, RevealGroup, RevealItem } from './ScrollReveal';

const CATEGORIES = ['All', 'Pitch', 'Marketing', 'Education', 'Onboarding', 'Report'];

export default function TemplatesShowcaseSection() {
  const navigate = useNavigate();
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [hasInteractedFilter, setHasInteractedFilter] = useState(false);
  const [loadingId, setLoadingId] = useState(null);

  const visibleTemplates = useMemo(() => {
    if (selectedCategory === 'All') return DECK_TEMPLATES.slice(0, 6);
    return DECK_TEMPLATES.filter((t) => t.category === selectedCategory);
  }, [selectedCategory]);

  const handleSelectCategory = (cat) => {
    setHasInteractedFilter(true);
    setSelectedCategory(cat);
  };

  const handleOpenTemplate = async (template) => {
    if (loadingId) return;
    setLoadingId(template.id);
    try {
      const deck = templateToDeck(template);
      const themeObj = themes.find((t) => t.id === template.themeId) || themes[0];

      let savedPresentationId = null;
      try {
        const saveRes = await savePresentation({
          title: template.name,
          prompt: template.description,
          content: deck.content,
          theme: template.themeId,
          slidesCount: deck.slidesCount,
        });
        savedPresentationId = saveRes?.data?._id || null;
        window.dispatchEvent(new CustomEvent('refresh-sidebar-decks'));
      } catch {
        // Offline / guest fallback handled silently
      }

      toast.success(`Template "${template.name}" loaded`);
      navigate('/preview', {
        state: {
          presentation: deck.presentation,
          presentationId: savedPresentationId,
          title: template.name,
          theme: themeObj,
          themeId: template.themeId,
          textAmount: template.textAmount,
        },
      });
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <section
      id="templates"
      className="border-t border-border bg-[#151515] py-20 sm:py-28 px-5 sm:px-6"
    >
      <div className="max-w-6xl mx-auto">
        <RevealBlock className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="max-w-lg">
            <h2
              className="text-4xl sm:text-5xl font-normal tracking-[-0.02em] text-foreground leading-[1.04]"
              style={{ fontFamily: "'Instrument Serif', Georgia, serif" }}
            >
              Start from a{' '}
              <em className="italic text-orange-500 font-normal">finished structure.</em>
            </h2>
            <p className="mt-3 text-sm sm:text-[15px] text-neutral-400 leading-relaxed">
              Open any template directly in the outline editor with zero wait time.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter templates by category"
            className="flex flex-wrap items-center gap-1.5"
          >
            {CATEGORIES.map((cat) => {
              const active = cat === selectedCategory;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-orange-500 text-white border-orange-500'
                      : 'bg-card text-neutral-400 border-border hover:text-neutral-100 hover:border-neutral-600'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </RevealBlock>

        {/* Clean Typographic Template Cards — Staggered on Scroll */}
        <RevealGroup
          key={selectedCategory}
          stagger={0.08}
          delayChildren={0.05}
          useImmediate={hasInteractedFilter}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
        >
          {visibleTemplates.map((tpl) => {
            const themeObj = themes.find((t) => t.id === tpl.themeId) || themes[0];
            const swatchColor =
              themeObj.id === 'noir' ? themeObj.colors.accent : themeObj.colors.primary;
            const isOpening = loadingId === tpl.id;

            return (
              <RevealItem key={tpl.id}>
                <button
                  type="button"
                  onClick={() => handleOpenTemplate(tpl)}
                  disabled={Boolean(loadingId)}
                  className="w-full h-full group text-left rounded-2xl border border-border bg-card hover:border-orange-500/60 transition-colors p-6 flex flex-col justify-between gap-6 cursor-pointer disabled:opacity-70"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <span className="text-[11px] font-medium text-orange-400">
                        {tpl.category}
                      </span>
                      <span className="text-[11px] font-medium tabular-nums text-neutral-500">
                        {tpl.slides.length} slides
                      </span>
                    </div>

                    <h3 className="text-lg font-semibold text-foreground group-hover:text-orange-400 transition-colors">
                      {tpl.name}
                    </h3>
                    <p className="text-sm text-neutral-400 mt-1.5 leading-relaxed">
                      {tpl.description}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-border/80 flex items-center justify-between text-xs text-neutral-400">
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: swatchColor }}
                      />
                      <span>{themeObj.name}</span>
                    </span>
                    {isOpening ? (
                      <Loader2 className="w-4 h-4 animate-spin text-orange-400 shrink-0" />
                    ) : (
                      <ArrowUpRight className="w-4 h-4 text-neutral-500 group-hover:text-orange-400 transition-colors shrink-0" />
                    )}
                  </div>
                </button>
              </RevealItem>
            );
          })}
        </RevealGroup>
      </div>
    </section>
  );
}
