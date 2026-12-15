/**
 * Decouples `localAgentStore` from React component state inside `PresentationView`,
 * mirroring Underleaf's `document-bridge.ts`.
 */

let activeBridge;

export function setSlideBridge(next) {
  activeBridge = next;
}

export function getSlideBridge() {
  return activeBridge;
}

/**
 * Synchronize editor `elements[]` alongside top-level `heading` / `content`
 * updates so `extractSlideRoles()` always reflects agent mutations.
 */
export function syncSlideElements(slide, { heading, content } = {}) {
  if (!slide || !Array.isArray(slide.elements) || slide.elements.length === 0) {
    return slide;
  }

  const hasTextEls = slide.elements.some((e) => e && e.type === "text");
  if (!hasTextEls) {
    return {
      ...slide,
      elements: slide.elements.map((el) => {
        if (el?.type === "heading" && heading !== undefined) {
          return { ...el, content: heading };
        }
        if (el?.type === "bullet" && Array.isArray(content)) {
          return { ...el, items: content };
        }
        return el;
      }),
    };
  }

  let nextElements = [...slide.elements];
  if (heading !== undefined) {
    const headingIdx = nextElements.findIndex((e) => e?.type === "text" && e.bold);
    const fallbackIdx = headingIdx >= 0 ? headingIdx : nextElements.findIndex((e) => e?.type === "text");
    if (fallbackIdx >= 0) {
      nextElements[fallbackIdx] = { ...nextElements[fallbackIdx], content: heading };
    }
  }
  return { ...slide, elements: nextElements };
}

/**
 * Create a live bridge over `PresentationView` state & `useUndoHistory`.
 */
export function createPresentationBridge({
  getState,
  applyOps,
  applyUndoOps,
  jumpToSlide,
}) {
  return {
    read: () => getState(),
    applyOps: (ops) => applyOps(ops),
    applyUndo: (undoOps) => applyUndoOps(undoOps),
    jumpTo: (slideId) => jumpToSlide?.(slideId),
  };
}
