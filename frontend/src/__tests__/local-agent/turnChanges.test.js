import { describe, it, expect } from "vitest";
import {
  describeSlideDiff,
  diffSlides,
  planSlideUndo,
  reviewAfterUndo,
  runSlideUndoOps,
} from "../../features/local-agent/turnChanges";

describe("turnChanges slide diff & selective undo", () => {
  const s1 = { id: "s1", heading: "Intro", layout: "title-slide", content: ["Sub"] };
  const s2 = { id: "s2", heading: "Traction", layout: "content-only", content: ["10x growth"] };
  const s3 = { id: "s3", heading: "Closing", layout: "closing", content: ["Thanks"] };

  it("diffs added, changed, and removed slides by slide.id", () => {
    const after = [
      s1,
      { ...s2, heading: "10x YoY Traction", layout: "stat-grid", content: ["10x\nGrowth"] },
      { id: "s4", heading: "Roadmap", layout: "timeline", content: ["Q1\nLaunch"] },
    ];

    const changes = diffSlides([s1, s2, s3], after);
    expect(changes).toHaveLength(3);
    expect(changes.find((c) => c.id === "s2")?.kind).toBe("changed");
    expect(changes.find((c) => c.id === "s4")?.kind).toBe("added");
    expect(changes.find((c) => c.id === "s3")?.kind).toBe("removed");

    const fields = describeSlideDiff(changes.find((c) => c.id === "s2"));
    expect(fields.map((f) => f.label)).toEqual(["Layout", "Heading", "Bullets"]);
  });

  it("performs selective undo while keeping slides manually edited since the turn", () => {
    const afterS2 = { ...s2, layout: "stat-grid" };
    const afterS4 = { id: "s4", heading: "Roadmap", layout: "timeline", content: ["Q1"] };
    const changes = diffSlides([s1, s2], [s1, afterS2, afterS4]);

    // User manually edited s2 after the turn, while s4 stayed as the agent left it
    const current = [s1, { ...afterS2, heading: "User edited heading" }, afterS4];
    const plan = planSlideUndo(current, changes);

    expect(plan.reverted).toBe(1);
    expect(plan.kept).toBe(1);
    expect(reviewAfterUndo(plan)).toBe("partly-undone");

    const rolledBack = runSlideUndoOps(current, plan.ops);
    expect(rolledBack).toHaveLength(2);
    expect(rolledBack[1].heading).toBe("User edited heading");
  });

  it("fully reverts added, changed, and removed slides when untouched", () => {
    const after = [s1, { ...s2, heading: "Updated" }];
    const changes = diffSlides([s1, s2, s3], after);
    const plan = planSlideUndo(after, changes);

    expect(plan.reverted).toBe(2);
    expect(plan.kept).toBe(0);
    expect(reviewAfterUndo(plan)).toBe("undone");

    const restored = runSlideUndoOps(after, plan.ops);
    expect(restored.map((s) => s.id)).toEqual(["s1", "s2", "s3"]);
    expect(restored[1].heading).toBe("Traction");
  });
});
