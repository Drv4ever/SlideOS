/**
 * Slide-level diffing and selective per-turn Undo planning, adapted from
 * Underleaf's `turn-changes.ts` for SlideOS slides (keyed by `slide.id`).
 */

export const MAX_CHANGE_CHARS = 400_000;

export function sameValue(a, b) {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) {
    return false;
  }
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    return a.length === b.length && a.every((item, idx) => sameValue(item, b[idx]));
  }
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((k) => Object.prototype.hasOwnProperty.call(b, k) && sameValue(a[k], b[k]));
}

function slideIdOf(slide) {
  return typeof slide?.id === "string" && slide.id ? slide.id : undefined;
}

/**
 * Compute added, changed, and removed slides between two snapshots, matched by `slide.id`.
 */
export function diffSlides(before = [], after = []) {
  const out = [];
  const beforeById = new Map();
  before.forEach((slide) => {
    const id = slideIdOf(slide);
    if (id) beforeById.set(id, slide);
  });

  const afterIds = new Set();
  after.forEach((slide, index) => {
    const id = slideIdOf(slide);
    if (!id) return;
    afterIds.add(id);
    const prev = index > 0 ? slideIdOf(after[index - 1]) : undefined;
    const oldSlide = beforeById.get(id);
    if (!oldSlide) {
      out.push({ id, kind: "added", after: slide, ...(prev ? { prev } : {}), index });
    } else if (!sameValue(oldSlide, slide)) {
      out.push({ id, kind: "changed", before: oldSlide, after: slide, index });
    }
  });

  before.forEach((slide, index) => {
    const id = slideIdOf(slide);
    if (!id || afterIds.has(id)) return;
    const prev = index > 0 ? slideIdOf(before[index - 1]) : undefined;
    out.push({ id, kind: "removed", before: slide, ...(prev ? { prev } : {}), index });
  });

  return out;
}

export function keepable(changes = []) {
  return JSON.stringify(changes).length <= MAX_CHANGE_CHARS;
}

/**
 * Plan a selective rollback on `currentSlides`: only reverts a slide when it
 * still matches what the turn produced (`change.after`), leaving slides the
 * user or a later turn edited intact.
 */
export function planSlideUndo(currentSlides = [], changes = []) {
  const byId = new Map();
  currentSlides.forEach((slide) => {
    const id = slideIdOf(slide);
    if (id) byId.set(id, slide);
  });

  const ops = [];
  let reverted = 0;
  let kept = 0;

  for (const change of changes) {
    const now = byId.get(change.id);
    if (change.kind === "added") {
      if (!now) continue;
      if (change.after && sameValue(now, change.after)) {
        ops.push({ type: "remove", id: change.id });
        reverted += 1;
      } else {
        kept += 1;
      }
    } else if (change.kind === "changed") {
      if (now && change.after && change.before && sameValue(now, change.after)) {
        ops.push({ type: "replace", id: change.id, slide: change.before });
        reverted += 1;
      } else {
        kept += 1;
      }
    } else if (change.kind === "removed" && change.before && !now) {
      ops.push({
        type: "insert",
        slide: change.before,
        ...(change.prev ? { afterId: change.prev } : {}),
        index: change.index,
      });
      reverted += 1;
    }
  }

  return { ops, reverted, kept };
}

export function runSlideUndoOps(slides = [], ops = []) {
  const next = [...slides];
  for (const op of ops) {
    if (op.type === "insert") {
      const anchor = op.afterId ? next.findIndex((s) => slideIdOf(s) === op.afterId) : -1;
      next.splice(anchor >= 0 ? anchor + 1 : Math.min(op.index, next.length), 0, op.slide);
      continue;
    }
    const at = next.findIndex((s) => slideIdOf(s) === op.id);
    if (at < 0) continue;
    if (op.type === "remove") next.splice(at, 1);
    else next[at] = op.slide;
  }
  return next;
}

export function reviewAfterUndo(plan) {
  return plan.kept > 0 ? "partly-undone" : "undone";
}

export function slideCountLabel(count) {
  return count === 1 ? "1 slide" : `${count} slides`;
}

/**
 * Produce compact field-level summaries for the expandable Diff card in `TurnReviewRow`.
 */
export function describeSlideDiff(change) {
  const before = change.before || {};
  const after = change.after || {};
  const fields = [];

  const beforeLayout = before.layout || before.layoutPattern || "content-only";
  const afterLayout = after.layout || after.layoutPattern || "content-only";
  if (change.kind === "changed" && beforeLayout !== afterLayout) {
    fields.push({ label: "Layout", before: beforeLayout, after: afterLayout });
  }

  if (change.kind === "changed" && (before.heading || "") !== (after.heading || "")) {
    fields.push({ label: "Heading", before: before.heading || "", after: after.heading || "" });
  }

  const beforeBullets = Array.isArray(before.content) ? before.content : [];
  const afterBullets = Array.isArray(after.content) ? after.content : [];
  if (change.kind === "changed" && !sameValue(beforeBullets, afterBullets)) {
    fields.push({
      label: "Bullets",
      before: beforeBullets.join(" · "),
      after: afterBullets.join(" · "),
    });
  }

  if (
    change.kind === "changed" &&
    ((before.leftTitle || "") !== (after.leftTitle || "") ||
      (before.rightTitle || "") !== (after.rightTitle || ""))
  ) {
    fields.push({
      label: "Columns",
      before: `${before.leftTitle || "—"} | ${before.rightTitle || "—"}`,
      after: `${after.leftTitle || "—"} | ${after.rightTitle || "—"}`,
    });
  }

  if (change.kind === "changed" && (before.speakerNotes || "") !== (after.speakerNotes || "")) {
    fields.push({
      label: "Notes",
      before: before.speakerNotes || "(none)",
      after: after.speakerNotes || "(none)",
    });
  }

  if (change.kind === "changed" && !sameValue(before.image || null, after.image || null)) {
    fields.push({
      label: "Visual",
      before: before.image?.alt || before.imageKeyword || "None",
      after: after.image?.alt || after.imageKeyword || "Updated visual",
    });
  }

  return fields;
}
