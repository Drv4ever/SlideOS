import { useState, useMemo } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from './ui/dialog';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import SlideStage from './SlideStage';
import { computeSlideLayout } from '../utils/designedLayouts';
import { themes, THEME_CATEGORIES, resolveTheme } from '../utils/themes';
import {
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Sun,
  Moon,
  Check,
  Palette,
  Layers,
  Type,
} from 'lucide-react';

export function ThemePreviewDialog({
  isOpen,
  onClose,
  initialThemeId = 'cornflower',
  onApplyTheme,
  showSlideScope = true,
}) {
  const [selectedId, setSelectedId] = useState(initialThemeId);
  const [activeCategory, setActiveCategory] = useState('All');
  const [previewMode, setPreviewMode] = useState('light');
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);

  // Sync selectedId when modal opens with initialThemeId
  useMemo(() => {
    if (isOpen && initialThemeId) {
      setSelectedId(initialThemeId);
    }
  }, [isOpen, initialThemeId]);

  const activeTheme = useMemo(() => {
    return themes.find((t) => t.id === selectedId) || themes[0];
  }, [selectedId]);

  // Compute resolved design tokens for the selected theme in the current preview mode
  const resolvedDesignSystem = useMemo(() => {
    return resolveTheme(activeTheme, previewMode);
  }, [activeTheme, previewMode]);

  // Design theme shape matching computeSlideLayout requirements
  const designTheme = useMemo(() => {
    const c = resolvedDesignSystem.colors;
    return {
      primary: c.primary,
      accent: c.accent,
      background: c.background,
      surface: c.surface || c.cardFill,
      border: c.border || c.cardBorder,
      text: c.text,
      textMuted: c.textMuted,
      headingFont: resolvedDesignSystem.fontFamily.heading,
      bodyFont: resolvedDesignSystem.fontFamily.body,
      cardFill: c.cardFill,
      cardBorder: c.cardBorder,
      cardStyle: resolvedDesignSystem.cardStyle,
      decorStyle: resolvedDesignSystem.decorStyle,
      mode: resolvedDesignSystem.mode,
    };
  }, [resolvedDesignSystem]);

  const demoSlides = useMemo(() => {
    return activeTheme.demoDeck || [];
  }, [activeTheme]);

  const activeDemoSlide = demoSlides[activeSlideIndex] || demoSlides[0] || {
    heading: activeTheme.name,
    content: ['Sample presentation slide in this theme.'],
    layout: 'title-slide',
  };

  const layoutDesc = useMemo(() => {
    return computeSlideLayout(activeDemoSlide, designTheme, {
      index: activeSlideIndex,
      total: demoSlides.length || 3,
    });
  }, [activeDemoSlide, designTheme, activeSlideIndex, demoSlides.length]);

  const filteredThemes = useMemo(() => {
    if (activeCategory === 'All') return themes;
    return themes.filter((t) => t.category === activeCategory);
  }, [activeCategory]);

  const handleApply = (scope = 'deck') => {
    if (onApplyTheme) {
      onApplyTheme(resolvedDesignSystem, scope);
    }
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-5xl! w-[95vw] h-[90vh] max-h-[850px] p-0 overflow-hidden flex flex-col bg-card border-border shadow-2xl rounded-2xl">
        {/* Header */}
        <DialogHeader className="px-6 py-4 border-b border-border/80 flex flex-row items-center justify-between shrink-0 bg-muted/20">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-orange-500/10 text-orange-500 flex items-center justify-center">
                <Palette className="w-4 h-4" />
              </div>
              <DialogTitle className="text-lg font-bold text-foreground">
                Theme Design System Studio
              </DialogTitle>
              <Badge variant="outline" className="text-[11px] font-semibold text-muted-foreground border-border/70">
                Lattice Inspired
              </Badge>
            </div>
            <DialogDescription className="text-xs text-muted-foreground mt-0.5">
              Preview live, rendered 16:9 slides with design recipes, typography, and card treatments before applying.
            </DialogDescription>
          </div>

          {/* Light / Dark Mode Toggle */}
          <div className="flex items-center gap-1 bg-muted p-1 rounded-xl border border-border">
            <button
              onClick={() => setPreviewMode('light')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                previewMode === 'light'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Sun className="w-3.5 h-3.5 text-amber-500" />
              <span>Light</span>
            </button>
            <button
              onClick={() => setPreviewMode('dark')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                previewMode === 'dark'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Moon className="w-3.5 h-3.5 text-blue-400" />
              <span>Dark</span>
            </button>
          </div>
        </DialogHeader>

        {/* Main Body: Left Sidebar (Theme List) + Right Viewport (Live Stage + Recipe) */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Theme Catalog Sidebar */}
          <div className="w-72 sm:w-80 border-r border-border flex flex-col bg-sidebar/50 shrink-0">
            {/* Category Filter Pills */}
            <div className="p-3 border-b border-border/60 overflow-x-auto flex gap-1.5 scrollbar-none">
              {THEME_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setActiveCategory(cat)}
                  className={`text-[10px] font-bold px-2.5 py-1 rounded-lg shrink-0 transition-all cursor-pointer ${
                    activeCategory === cat
                      ? 'bg-orange-500 text-white shadow-2xs'
                      : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Scrollable Themes List */}
            <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2">
              {filteredThemes.map((theme) => {
                const isSelected = theme.id === selectedId;
                const palette = previewMode === 'dark' ? theme.darkColors : theme.colors;
                return (
                  <button
                    key={theme.id}
                    onClick={() => {
                      setSelectedId(theme.id);
                      setActiveSlideIndex(0);
                    }}
                    className={`w-full text-left p-3 rounded-xl border transition-all flex flex-col gap-2 cursor-pointer ${
                      isSelected
                        ? 'border-orange-500 bg-orange-500/5 shadow-xs ring-1 ring-orange-500/30'
                        : 'border-border/70 bg-card hover:border-border hover:bg-muted/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                        {theme.name}
                        {isSelected && <Check className="w-3.5 h-3.5 text-orange-500" />}
                      </span>
                      <span className="text-[10px] font-medium text-muted-foreground">
                        {theme.category}
                      </span>
                    </div>

                    {/* Palette Swatches */}
                    <div className="flex items-center gap-1.5">
                      <div
                        className="w-4 h-4 rounded-full border border-black/10 shadow-2xs"
                        style={{ background: palette.primary }}
                        title="Primary"
                      />
                      <div
                        className="w-4 h-4 rounded-full border border-black/10 shadow-2xs"
                        style={{ background: palette.accent }}
                        title="Accent"
                      />
                      <div
                        className="w-4 h-4 rounded-full border border-black/10 shadow-2xs"
                        style={{ background: palette.background }}
                        title="Background"
                      />
                      <div
                        className="w-4 h-4 rounded-full border border-black/10 shadow-2xs"
                        style={{ background: palette.surface }}
                        title="Surface"
                      />
                      <span className="text-[10px] text-muted-foreground font-mono ml-auto truncate max-w-[110px]" title={theme.fontFamily.heading}>
                        {theme.fontFamily.heading}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Live Stage & Recipe Breakdown */}
          <div className="flex-1 flex flex-col min-w-0 overflow-y-auto bg-muted/10 p-6">
            {/* Live 16:9 Slide Canvas */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-foreground">
                    {activeTheme.name}
                  </h3>
                  <Badge variant="secondary" className="text-[10px] font-semibold">
                    {previewMode === 'dark' ? 'Dark Mode' : 'Light Mode'}
                  </Badge>
                  <span className="text-xs text-muted-foreground italic">
                    — {activeTheme.mood}
                  </span>
                </div>

                {/* Slide Carousel Controls */}
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground font-medium">
                    Slide {activeSlideIndex + 1} of {demoSlides.length}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setActiveSlideIndex((prev) => Math.max(0, prev - 1))}
                      disabled={activeSlideIndex === 0}
                      className="p-1 rounded-lg border border-border bg-card text-foreground hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                      title="Previous slide"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() =>
                        setActiveSlideIndex((prev) =>
                          Math.min(demoSlides.length - 1, prev + 1)
                        )
                      }
                      disabled={activeSlideIndex === demoSlides.length - 1}
                      className="p-1 rounded-lg border border-border bg-card text-foreground hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                      title="Next slide"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* 16:9 Slide Stage Container with Container Query */}
              <div
                className="w-full relative rounded-2xl overflow-hidden border border-border/80 shadow-[0_20px_50px_rgba(0,0,0,0.12)] bg-black/5"
                style={{
                  containerType: 'inline-size',
                  aspectRatio: '16 / 9',
                }}
              >
                <SlideStage
                  desc={layoutDesc}
                  animating={false}
                  accentFont={designTheme.headingFont}
                  bodyFont={designTheme.bodyFont}
                />
              </div>

              {/* Slide archetype thumbnails selector */}
              <div className="flex items-center justify-center gap-2 pt-1">
                {demoSlides.map((slide, idx) => (
                  <button
                    key={idx}
                    onClick={() => setActiveSlideIndex(idx)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                      activeSlideIndex === idx
                        ? 'border-orange-500 bg-orange-500 text-white shadow-xs'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted'
                    }`}
                  >
                    {idx === 0 ? '1. Title Slide' : idx === 1 ? '2. KPI & Cards' : '3. Impact Quote'}
                  </button>
                ))}
              </div>
            </div>

            {/* Design System Recipe Breakdown */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 mt-6 pt-5 border-t border-border/80">
              {/* Palette Card */}
              <div className="bg-card border border-border/80 rounded-xl p-3.5 flex flex-col gap-2">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-orange-500" />
                  Color Palette
                </span>
                <div className="flex flex-col gap-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3.5 h-3.5 rounded-md border border-black/10 shrink-0"
                        style={{ background: designTheme.primary }}
                      />
                      <span className="text-muted-foreground text-[11px] truncate">Primary</span>
                    </div>
                    <span className="font-mono font-bold text-[11px] text-foreground shrink-0">{designTheme.primary}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3.5 h-3.5 rounded-md border border-black/10 shrink-0"
                        style={{ background: designTheme.accent }}
                      />
                      <span className="text-muted-foreground text-[11px] truncate">Accent</span>
                    </div>
                    <span className="font-mono font-bold text-[11px] text-foreground shrink-0">{designTheme.accent}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3.5 h-3.5 rounded-md border border-black/10 shrink-0"
                        style={{ background: designTheme.background }}
                      />
                      <span className="text-muted-foreground text-[11px] truncate">Background</span>
                    </div>
                    <span className="font-mono font-bold text-[11px] text-foreground shrink-0">{designTheme.background}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3.5 h-3.5 rounded-md border border-black/10 shrink-0"
                        style={{ background: designTheme.surface }}
                      />
                      <span className="text-muted-foreground text-[11px] truncate">Card Surface</span>
                    </div>
                    <span className="font-mono font-bold text-[11px] text-foreground shrink-0">{designTheme.surface}</span>
                  </div>
                </div>
              </div>

              {/* Typography Card */}
              <div className="bg-card border border-border/80 rounded-xl p-3.5 flex flex-col gap-2">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest flex items-center gap-1.5">
                  <Type className="w-3.5 h-3.5 text-orange-500" />
                  Typography System
                </span>
                <div className="flex flex-col gap-1 text-xs">
                  <div>
                    <span className="text-muted-foreground text-[11px]">Heading Display: </span>
                    <span className="font-bold text-foreground">{designTheme.headingFont}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground text-[11px]">Body Text: </span>
                    <span className="font-bold text-foreground">{designTheme.bodyFont}</span>
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">
                    Weight: <span className="font-semibold text-foreground">700</span> | Top-aligned auto-fitting
                  </div>
                </div>
              </div>

              {/* Card Aesthetics & Motifs */}
              <div className="bg-card border border-border/80 rounded-xl p-3.5 flex flex-col gap-2">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-orange-500" />
                  Card & Decor Motifs
                </span>
                <div className="flex flex-col gap-1 text-xs">
                  <div>
                    <span className="text-muted-foreground text-[11px]">Card Radius: </span>
                    <span className="font-bold text-foreground">{activeTheme.cardStyle?.radius || '1rem'}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground text-[11px]">Motif Style: </span>
                    <span className="font-bold text-foreground capitalize">{activeTheme.decorStyle?.shape || 'Soft Blobs'}</span>
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">
                    Divider: <span className="font-semibold text-foreground">{activeTheme.decorStyle?.showDivider ? 'Included' : 'Minimal'}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-3.5 border-t border-border flex items-center justify-between shrink-0 bg-muted/20">
          <div className="text-xs text-muted-foreground flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-orange-500" />
            <span>Theme recipe synchronizes with AI remix & PowerPoint export</span>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={onClose} className="cursor-pointer">
              Cancel
            </Button>
            {showSlideScope && (
              <Button
                variant="outline"
                onClick={() => handleApply('slide')}
                className="cursor-pointer border-border"
              >
                Apply to Current Slide
              </Button>
            )}
            <Button
              onClick={() => handleApply('deck')}
              className="bg-orange-500 hover:bg-orange-600 text-white font-bold cursor-pointer shadow-sm"
            >
              Apply to Entire Deck
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
