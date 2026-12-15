import { useState, useMemo } from 'react';
import {
  Palette,
  Sun,
  Moon,
  Layers,
  Type,
  ChevronRight,
  Maximize2,
  Undo2,
  Check,
} from 'lucide-react';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { ThemePreviewDialog } from './ThemePreviewDialog';
import {
  themes,
  CURATED_LOOKUP,
  FONT_PAIRINGS,
  FONT_CHOICES,
  resolveTheme,
} from '../utils/themes';

export function DesignPanel({
  themeId,
  designTheme,
  setDesignTheme,
  activeSlide,
  updateSlideBackground,
  applyThemeToDeck,
  applyThemeToSlide,
  slideNotes,
  activeIndex,
  updateSlideNote,
}) {
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [applyScope, setApplyScope] = useState('deck'); // 'deck' | 'slide'
  const [selectedPairing, setSelectedPairing] = useState('');

  const currentThemeMeta = useMemo(() => {
    return CURATED_LOOKUP[themeId] || CURATED_LOOKUP.cornflower;
  }, [themeId]);

  const currentMode = designTheme.mode || (currentThemeMeta.colors?.background === '#0f172a' ? 'dark' : 'light');

  // Handle Light / Dark Mode Toggle
  const handleToggleMode = (targetMode) => {
    const updated = resolveTheme(
      {
        id: themeId,
        colors: {
          ...designTheme,
          // Let resolveTheme supply the targeted mode's background and surface if not manually overridden
          primary: designTheme.primary,
          accent: designTheme.accent,
        },
        fontFamily: {
          heading: designTheme.headingFont,
          body: designTheme.bodyFont,
        },
      },
      targetMode
    );

    const newDesignTheme = {
      ...designTheme,
      background: updated.colors.background,
      surface: updated.colors.surface,
      border: updated.colors.border,
      text: updated.colors.text,
      textMuted: updated.colors.textMuted,
      cardFill: updated.colors.cardFill,
      cardBorder: updated.colors.cardBorder,
      mode: targetMode,
    };

    setDesignTheme(newDesignTheme);

    if (applyScope === 'deck') {
      applyThemeToDeck({
        background: { type: 'color', value: updated.colors.background },
        textColor: updated.colors.text,
        primary: updated.colors.primary,
        accent: updated.colors.accent,
        fontFamily: updated.fontFamily.body,
        mode: targetMode,
      });
    } else {
      updateSlideBackground({
        type: 'color',
        value: updated.colors.background,
      });
    }
  };

  // Handle Card Style Variation
  const handleCardStyleSelect = (styleKey) => {
    let radius = '0.75rem';
    let shadow = '0 4px 16px -2px rgba(0,0,0,0.05)';
    let cardFill = designTheme.surface;
    let cardBorder = designTheme.border;

    if (styleKey === 'minimal') {
      radius = '0.5rem';
      shadow = 'none';
      cardBorder = 'transparent';
    } else if (styleKey === 'elevated') {
      radius = '1.25rem';
      shadow = '0 10px 30px -4px rgba(0,0,0,0.1)';
    } else if (styleKey === 'bordered') {
      radius = '0.5rem';
      shadow = 'none';
      cardBorder = designTheme.primary;
    }

    setDesignTheme((prev) => ({
      ...prev,
      cardStyle: { radius, shadow },
      cardBorder,
    }));
  };

  // Handle Token Changes
  const handleColorChange = (key, value) => {
    setDesignTheme((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  // Handle Font Pairing Preset Selection
  const handlePairingSelect = (e) => {
    const pairingName = e.target.value;
    setSelectedPairing(pairingName);
    const pairing = FONT_PAIRINGS.find((p) => p.name === pairingName);
    if (!pairing) return;

    setDesignTheme((prev) => ({
      ...prev,
      headingFont: pairing.heading,
      bodyFont: pairing.body,
    }));
  };

  // Theme Applied from the Modal
  const handleApplyFromModal = (resolvedTheme, scope) => {
    const c = resolvedTheme.colors;
    const newDesignTheme = {
      ...designTheme,
      primary: c.primary,
      accent: c.accent,
      background: c.background,
      surface: c.surface,
      border: c.border,
      text: c.text,
      textMuted: c.textMuted,
      cardFill: c.cardFill,
      cardBorder: c.cardBorder,
      headingFont: resolvedTheme.fontFamily.heading,
      bodyFont: resolvedTheme.fontFamily.body,
      cardStyle: resolvedTheme.cardStyle,
      decorStyle: resolvedTheme.decorStyle,
      mode: resolvedTheme.mode,
    };

    setDesignTheme(newDesignTheme);

    if (scope === 'deck') {
      applyThemeToDeck({
        themeId: resolvedTheme.id,
        background: { type: 'color', value: c.background },
        textColor: c.text,
        primary: c.primary,
        accent: c.accent,
        fontFamily: resolvedTheme.fontFamily.body,
        headingFont: resolvedTheme.fontFamily.heading,
        mode: resolvedTheme.mode,
      });
    } else {
      applyThemeToSlide({
        background: { type: 'color', value: c.background },
        textColor: c.text,
        accent: c.accent,
        fontFamily: resolvedTheme.fontFamily.body,
      });
    }
  };

  return (
    <div className="flex flex-col gap-5 py-2">
      {/* 1. ACTIVE THEME SYSTEM CARD */}
      <div className="bg-sidebar-accent border border-border/90 rounded-2xl p-4 flex flex-col gap-3 shadow-2xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div
              className="w-3.5 h-3.5 rounded-full border border-black/10 shadow-2xs"
              style={{ background: designTheme.primary }}
            />
            <span className="text-xs font-bold text-sidebar-accent-foreground">
              {currentThemeMeta.name || themeId}
            </span>
          </div>
          <Badge variant="outline" className="text-[10px] uppercase font-bold text-orange-500 border-orange-500/30 bg-orange-500/5">
            {currentThemeMeta.category || 'Theme System'}
          </Badge>
        </div>

        {/* Color preview bar */}
        <div className="flex items-center h-2.5 rounded-full overflow-hidden border border-border/80">
          <div className="flex-1 h-full" style={{ background: designTheme.primary }} title="Primary" />
          <div className="flex-1 h-full" style={{ background: designTheme.accent }} title="Accent" />
          <div className="flex-1 h-full" style={{ background: designTheme.surface }} title="Surface" />
          <div className="flex-1 h-full" style={{ background: designTheme.background }} title="Background" />
        </div>

        <button
          onClick={() => setIsPreviewOpen(true)}
          className="w-full flex items-center justify-between px-3 py-2 bg-card hover:bg-muted border border-border/80 rounded-xl text-xs font-bold text-foreground transition-all cursor-pointer group shadow-2xs"
        >
          <div className="flex items-center gap-2">
            <Palette className="w-3.5 h-3.5 text-orange-500" />
            <span>Browse 12 Theme Systems</span>
          </div>
          <ChevronRight className="w-3.5 h-3.5 text-muted-foreground group-hover:translate-x-0.5 transition-transform" />
        </button>
      </div>

      {/* 2. APPLICATION SCOPE CONTROL */}
      <div className="flex flex-col gap-2">
        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-none">
          Customization Scope
        </span>
        <div className="grid grid-cols-2 gap-1.5 bg-sidebar-accent p-1 rounded-xl border border-border">
          <button
            onClick={() => setApplyScope('deck')}
            className={`py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              applyScope === 'deck'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Whole Deck
          </button>
          <button
            onClick={() => setApplyScope('slide')}
            className={`py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              applyScope === 'slide'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Active Slide
          </button>
        </div>
      </div>

      {/* 3. LIGHT / DARK MODE TOGGLE */}
      <div className="flex flex-col gap-2">
        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-none">
          Appearance Mode
        </span>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => handleToggleMode('light')}
            className={`flex items-center justify-center gap-2 py-2 px-3 border rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-[0.98] ${
              currentMode === 'light'
                ? 'border-orange-500 bg-orange-500/10 text-orange-500 shadow-2xs ring-1 ring-orange-500/30'
                : 'border-border bg-sidebar-accent hover:bg-muted text-muted-foreground hover:text-foreground'
            }`}
          >
            <Sun className="w-4 h-4 text-amber-500" />
            <span>Light Mode</span>
          </button>

          <button
            onClick={() => handleToggleMode('dark')}
            className={`flex items-center justify-center gap-2 py-2 px-3 border rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-[0.98] ${
              currentMode === 'dark'
                ? 'border-orange-500 bg-orange-500/10 text-orange-500 shadow-2xs ring-1 ring-orange-500/30'
                : 'border-border bg-sidebar-accent hover:bg-muted text-muted-foreground hover:text-foreground'
            }`}
          >
            <Moon className="w-4 h-4 text-blue-400" />
            <span>Dark Mode</span>
          </button>
        </div>
      </div>

      {/* 4. CARD ARCHITECTURE & STYLE VARIATIONS */}
      <div className="flex flex-col gap-2.5">
        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-none">
          Card Style Variations
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          <button
            onClick={() => handleCardStyleSelect('minimal')}
            className="flex flex-col items-center justify-center py-2 px-1 border border-border rounded-xl bg-sidebar-accent hover:bg-muted text-[11px] font-bold text-sidebar-accent-foreground transition-all cursor-pointer active:scale-[0.98]"
            title="Clean, borderless card surface"
          >
            <span>Minimal</span>
          </button>
          <button
            onClick={() => handleCardStyleSelect('elevated')}
            className="flex flex-col items-center justify-center py-2 px-1 border border-border rounded-xl bg-sidebar-accent hover:bg-muted text-[11px] font-bold text-sidebar-accent-foreground transition-all cursor-pointer active:scale-[0.98]"
            title="Soft rounded surface with subtle depth"
          >
            <span>Elevated</span>
          </button>
          <button
            onClick={() => handleCardStyleSelect('bordered')}
            className="flex flex-col items-center justify-center py-2 px-1 border border-border rounded-xl bg-sidebar-accent hover:bg-muted text-[11px] font-bold text-sidebar-accent-foreground transition-all cursor-pointer active:scale-[0.98]"
            title="Crisp high-contrast brand border"
          >
            <span>Bordered</span>
          </button>
        </div>
      </div>

      {/* 5. LIVE TOKEN PALETTE ADJUSTMENTS */}
      <div className="flex flex-col gap-3">
        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-none">
          Brand Colors & Palette
        </span>

        {/* Primary Brand Color */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-foreground">Primary Brand</span>
            <span className="text-[10px] text-muted-foreground">Headings, accents & badges</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={designTheme.primary?.startsWith('#') ? designTheme.primary : `#${designTheme.primary}`}
              onChange={(e) => handleColorChange('primary', e.target.value)}
              className="w-8 h-8 rounded-lg border-0 cursor-pointer bg-transparent shadow-xs"
            />
            <span className="text-[11px] font-mono text-muted-foreground uppercase">
              {designTheme.primary}
            </span>
          </div>
        </div>

        {/* Accent Pop Color */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-foreground">Accent Highlight</span>
            <span className="text-[10px] text-muted-foreground">Metrics, tags & callouts</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={designTheme.accent?.startsWith('#') ? designTheme.accent : `#${designTheme.accent}`}
              onChange={(e) => handleColorChange('accent', e.target.value)}
              className="w-8 h-8 rounded-lg border-0 cursor-pointer bg-transparent shadow-xs"
            />
            <span className="text-[11px] font-mono text-muted-foreground uppercase">
              {designTheme.accent}
            </span>
          </div>
        </div>

        {/* Slide Background Fill */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-foreground">Slide Canvas Fill</span>
            <span className="text-[10px] text-muted-foreground">Background canvas color</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={
                activeSlide?.background?.type === 'color'
                  ? activeSlide.background.value
                  : designTheme.background?.startsWith('#')
                  ? designTheme.background
                  : `#${designTheme.background}`
              }
              onChange={(e) => {
                const val = e.target.value;
                if (applyScope === 'deck') {
                  handleColorChange('background', val);
                  applyThemeToDeck({ background: { type: 'color', value: val } });
                } else {
                  updateSlideBackground({ type: 'color', value: val });
                }
              }}
              className="w-8 h-8 rounded-lg border-0 cursor-pointer bg-transparent shadow-xs"
            />
            <span className="text-[11px] font-mono text-muted-foreground uppercase">
              {activeSlide?.background?.value || designTheme.background}
            </span>
          </div>
        </div>
      </div>

      {/* 6. TYPOGRAPHY & FONT PAIRINGS */}
      <div className="flex flex-col gap-2.5">
        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-none">
          Typography System
        </span>

        {/* Preset Pairings Dropdown */}
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
            Curated Font Pairing
          </label>
          <select
            value={selectedPairing}
            onChange={handlePairingSelect}
            className="w-full bg-sidebar-accent border border-border/80 rounded-xl px-3 py-2 text-xs font-medium text-sidebar-accent-foreground focus:ring-1.5 focus:ring-orange-500/25 focus:border-orange-500 outline-none transition-all cursor-pointer"
          >
            <option value="">Select a curated pairing...</option>
            {FONT_PAIRINGS.map((fp) => (
              <option key={fp.name} value={fp.name}>
                {fp.name} ({fp.heading} + {fp.body})
              </option>
            ))}
          </select>
        </div>

        {/* Individual Selectors */}
        <div className="grid grid-cols-2 gap-2 mt-1">
          <div className="flex flex-col gap-1">
            <label htmlFor="heading-font-sel" className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider">
              Heading Font
            </label>
            <select
              id="heading-font-sel"
              value={designTheme.headingFont}
              onChange={(e) =>
                setDesignTheme((prev) => ({ ...prev, headingFont: e.target.value }))
              }
              className="w-full bg-sidebar-accent border border-border/80 rounded-xl px-2.5 py-1.5 text-xs text-sidebar-accent-foreground outline-none transition-all cursor-pointer"
            >
              {FONT_CHOICES.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="body-font-sel" className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider">
              Body Font
            </label>
            <select
              id="body-font-sel"
              value={designTheme.bodyFont}
              onChange={(e) =>
                setDesignTheme((prev) => ({ ...prev, bodyFont: e.target.value }))
              }
              className="w-full bg-sidebar-accent border border-border/80 rounded-xl px-2.5 py-1.5 text-xs text-sidebar-accent-foreground outline-none transition-all cursor-pointer"
            >
              {FONT_CHOICES.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 7. PRESENTER NOTES */}
      <div className="flex flex-col gap-2 flex-1 min-h-[140px] pt-1">
        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-none">
          Presenter Notes
        </span>
        <textarea
          value={slideNotes[activeIndex] || ''}
          onChange={(e) => updateSlideNote(activeIndex, e.target.value)}
          placeholder="Write speaker notes here to guide your talk..."
          className="w-full border border-border rounded-xl p-3 text-xs text-sidebar-accent-foreground bg-sidebar-accent focus:ring-1.5 focus:ring-orange-500/20 focus:border-orange-500 outline-none resize-none leading-relaxed min-h-[100px] shadow-2xs"
        />
      </div>

      {/* Theme Preview Dialog Modal */}
      <ThemePreviewDialog
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        initialThemeId={themeId}
        onApplyTheme={handleApplyFromModal}
        showSlideScope={true}
      />
    </div>
  );
}
export default DesignPanel;
