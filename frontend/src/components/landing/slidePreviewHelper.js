import { themes } from '../../utils/themes';

/**
 * Convert a SlideOS theme entry from utils/themes.js into the flat designTheme
 * object consumed by computeSlideLayout() and SlideStage.
 */
export function toDesignTheme(themeObj, preferDark = false) {
  const base = themeObj || themes[0];
  const palette = preferDark && base.darkColors ? base.darkColors : base.colors;
  return {
    primary: palette.primary || '#f97316',
    accent: palette.accent || '#fb923c',
    background: palette.background || '#ffffff',
    surface: palette.surface || '#f5f5f5',
    border: palette.border || '#e5e7eb',
    text: palette.text || '#111827',
    textMuted: palette.textMuted || '#6b7280',
    cardFill: palette.cardFill || palette.surface,
    cardBorder: palette.cardBorder || palette.border,
    headingFont: base.fontFamily?.heading || 'Space Grotesk',
    bodyFont: base.fontFamily?.body || 'DM Sans',
  };
}

/**
 * Curated themes featured in interactive landing previews, drawn directly from
 * SlideOS's 12-theme catalog.
 */
export const FEATURED_THEME_IDS = ['cornflower', 'noir', 'terra', 'midnight', 'dalibio', 'orbit'];

export const HERO_DEMO_DECK = {
  title: 'Q4 Product & Infrastructure Strategy',
  slides: [
    {
      heading: 'Q4 Product & Platform Roadmap',
      content: ['Aligning architecture, customer delivery, and operational discipline'],
      layout: 'title-slide',
    },
    {
      heading: 'Core Delivery Benchmarks',
      content: [
        '16:9\nNative widescreen layout geometry shared across web and PPTX',
        '12\nCurated typographic design systems ready out of the box',
        '1.8s\nDebounced cloud & local autosave with full undo history',
        '1:1\nEditable OpenXML shapes & text boxes exported client-side',
      ],
      layout: 'stat-grid',
    },
    {
      heading: 'Execution Timeline',
      content: [
        'Week 1: Outline & Thesis\nCapture core narrative in plain language or raw meeting notes',
        'Week 2: Design & Remix\nApply theme tokens, rearrange blocks, and refine speaker notes',
        'Week 3: Deliver & Share\nExport editable PowerPoint files or publish a read-only link',
      ],
      layout: 'timeline',
    },
    {
      heading: 'Two Editing Surfaces, One Render Truth',
      content: [
        'Outline Editor\nEdit headings and bullets rapidly without touching manual coordinates',
        'Visual Canvas\nDrag blocks, swap backgrounds, and fine-tune typography per slide',
      ],
      layout: 'two-column',
    },
  ],
};
