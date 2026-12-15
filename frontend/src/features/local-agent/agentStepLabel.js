const TOOL_LABELS = Object.freeze({
  slideos_read_deck: { active: "Reading presentation", past: "Read presentation" },
  slideos_inspect_slide: { active: "Inspecting slide", past: "Inspected slide" },
  slideos_audit_deck: { active: "Auditing deck", past: "Audited deck" },
  slideos_apply_edits: { active: "Editing slides", past: "Edited slides" },
  slideos_set_speaker_notes: { active: "Writing speaker notes", past: "Updated speaker notes" },
  slideos_update_theme: { active: "Updating theme", past: "Updated theme" },
  slideos_refresh_image: { active: "Refreshing visual", past: "Refreshed visual" },
  slideos_attach_image: { active: "Placing attached image", past: "Placed attached image" },
  web_search: { active: "Searching the web", past: "Searched the web" },
  shell: { active: "Running command", past: "Ran command" },
  file_read: { active: "Reading file", past: "Read file" },
  file_change: { active: "Editing file", past: "Edited file" },
});

/**
 * Human-readable label for a running, completed, or failed agent tool step.
 */
export function agentStepLabel(step) {
  const entry = TOOL_LABELS[step?.name];
  if (entry) {
    const base = step.status === "running" ? entry.active : entry.past;
    return step.action ? `${base} (${step.action})` : base;
  }
  const cleanName = String(step?.name || "step").replace(/^slideos_/, "").replace(/_/g, " ");
  return step?.action ? `${cleanName} (${step.action})` : cleanName;
}

/**
 * Summarize a list of finished tool steps into a compact one-line header.
 */
export function summarizeSteps(steps = []) {
  const counts = new Map();
  for (const step of steps) {
    const base = TOOL_LABELS[step?.name]?.past || String(step?.name || "step").replace(/_/g, " ");
    counts.set(base, (counts.get(base) ?? 0) + 1);
  }
  const parts = Array.from(counts.entries()).map(([label, count]) =>
    count > 1 ? `${label} ×${count}` : label
  );
  if (parts.length <= 2) return parts.join(" · ");
  return `${parts.slice(0, 2).join(" · ")} +${parts.length - 2}`;
}

/**
 * Return failed steps that were not recovered by a subsequent successful call
 * to the same tool name.
 */
export function unrecoveredFailures(steps = []) {
  const failed = [];
  for (let i = 0; i < steps.length; i += 1) {
    const step = steps[i];
    if (step?.status !== "failed") continue;
    const recoveredLater = steps
      .slice(i + 1)
      .some((later) => later?.name === step.name && later?.status === "done");
    if (!recoveredLater) {
      failed.push(step);
    }
  }
  return failed;
}
