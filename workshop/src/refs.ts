import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Workspace } from "./types.ts";

export interface ResolvedRef {
  ref: string;
  ok: boolean;
  kind: string;
  authority: "accepted" | "proposed" | "workshop" | "interim" | "unknown";
  title?: string;
  excerpt?: string;
}

function handbookExcerpt(body: string, detail: "brief" | "standard" | "full"): string {
  const text = body
    .replace(/^---[\s\S]*?---/, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const limit = detail === "brief" ? 160 : detail === "standard" ? 480 : 1200;
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

export function resolveRef(
  workspace: Workspace,
  ref: string,
  detail: "brief" | "standard" | "full" = "standard",
): ResolvedRef {
  if (/^SIM-\d{4}$/.test(ref)) {
    const record = workspace.issues.get(ref);
    return {
      ref,
      ok: Boolean(record),
      kind: "issue",
      authority: "workshop",
      title: record ? String(record.data.title) : undefined,
    };
  }
  if (/^PROJ-[a-z0-9-]+$/.test(ref)) {
    const record = workspace.projects.get(ref);
    return {
      ref,
      ok: Boolean(record),
      kind: "project",
      authority: "workshop",
      title: record ? String(record.data.title) : undefined,
    };
  }
  if (/^NOTE-\d{4}$/.test(ref)) {
    return { ref, ok: workspace.notes.has(ref), kind: "note", authority: "workshop" };
  }
  if (/^EV-\d{4}$/.test(ref)) {
    return { ref, ok: workspace.evidence.has(ref), kind: "evidence", authority: "workshop" };
  }
  if (/^REV-\d{4}$/.test(ref)) {
    return { ref, ok: workspace.reviews.has(ref), kind: "review", authority: "workshop" };
  }
  if (/^who-[a-z0-9-]+$/.test(ref)) {
    const record = workspace.contributors.get(ref);
    return {
      ref,
      ok: Boolean(record),
      kind: "contributor",
      authority: "workshop",
      title: record ? String(record.data.title) : undefined,
    };
  }
  if (/^D-\d{3}$/.test(ref)) {
    return {
      ref,
      ok: workspace.decisions.has(ref),
      kind: "decision",
      authority: "accepted",
      title: ref,
    };
  }
  if (/^P-\d{3}$/.test(ref)) {
    const adopted = workspace.adoptedProposals.has(ref);
    return {
      ref,
      ok: workspace.proposals.has(ref),
      kind: "proposal",
      authority: adopted ? "accepted" : "proposed",
      title: ref,
    };
  }
  if (/^I(?:[1-9]|1[0-5])$/.test(ref)) {
    return {
      ref,
      ok: workspace.invariants.has(ref),
      kind: "invariant",
      authority: "accepted",
      title: ref,
    };
  }
  if (/^M[0-5]$/.test(ref) || /^roadmap:M[0-5]$/.test(ref)) {
    const milestone = ref.replace("roadmap:", "");
    return {
      ref,
      ok: workspace.milestones.has(milestone),
      kind: "milestone",
      authority: "accepted",
      title: milestone,
    };
  }
  if (/^OD-W\d+$/.test(ref)) {
    return {
      ref,
      ok: workspace.openDecisions.has(ref),
      kind: "open-decision",
      authority: "proposed",
      title: ref,
    };
  }
  if (/^REQ-[A-Z0-9-]+$/.test(ref)) {
    return {
      ref,
      ok: workspace.requirementIds.has(ref),
      kind: "requirement",
      authority: "accepted",
      title: ref,
    };
  }

  const [page, slug] = ref.split("#");
  const handbook = workspace.handbookPages.get(page);
  if (handbook) {
    if (slug && !handbook.headings.includes(slug) && !handbook.requirementIds.includes(slug)) {
      return { ref, ok: false, kind: "handbook-section", authority: "unknown" };
    }
    return {
      ref,
      ok: true,
      kind: slug ? "handbook-section" : "handbook-page",
      authority: page.startsWith("workshop") ? "proposed" : "accepted",
      title: handbook.title,
      excerpt: handbookExcerpt(handbook.body, detail),
    };
  }

  const asFile = join(workspace.repoRoot, ref);
  if (existsSync(asFile)) {
    return { ref, ok: true, kind: "artifact", authority: "workshop", title: ref };
  }
  const asDoc = join(workspace.docsRoot, ref);
  if (existsSync(asDoc)) {
    return { ref, ok: true, kind: "artifact", authority: "workshop", title: ref };
  }

  return { ref, ok: false, kind: "unknown", authority: "unknown" };
}

export function detectCycle(nodes: Map<string, string[]>): string[] | null {
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const stack: string[] = [];

  const visit = (id: string): string[] | null => {
    if (visiting.has(id)) {
      const start = stack.indexOf(id);
      return [...stack.slice(start), id];
    }
    if (visited.has(id)) return null;
    visiting.add(id);
    stack.push(id);
    for (const next of nodes.get(id) ?? []) {
      const cycle = visit(next);
      if (cycle) return cycle;
    }
    stack.pop();
    visiting.delete(id);
    visited.add(id);
    return null;
  };

  for (const id of nodes.keys()) {
    const cycle = visit(id);
    if (cycle) return cycle;
  }
  return null;
}
