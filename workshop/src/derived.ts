import type { IssueRecord, Workspace } from "./types.ts";
import { assertNever } from "./types.ts";

export interface Blocker {
  kind: "dependency" | "note" | "proposal" | "question" | "project";
  ref: string;
  reason: string;
}

function issueOf(workspace: Workspace, id: string): IssueRecord | null {
  const record = workspace.issues.get(id);
  return record ? (record.data as unknown as IssueRecord) : null;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

export function resolvedBlockerIds(workspace: Workspace): Set<string> {
  const resolved = new Set<string>();
  for (const note of workspace.notes.values()) {
    if (note.data.kind !== "blocker-resolution") continue;
    if (typeof note.data.resolves === "string") resolved.add(note.data.resolves);
  }
  return resolved;
}

export function openBlockerNotes(workspace: Workspace, issueId: string) {
  const resolved = resolvedBlockerIds(workspace);
  return [...workspace.notes.values()].filter((note) => {
    if (note.data.kind !== "blocker") return false;
    if (resolved.has(String(note.data.id))) return false;
    const relates = Array.isArray(note.data.relatesTo)
      ? (note.data.relatesTo as string[])
      : [];
    return relates.includes(issueId);
  });
}

export function proposalBlocksIssue(workspace: Workspace, issue: IssueRecord): Blocker[] {
  const blockers: Blocker[] = [];
  for (const ref of stringList(issue.requiresAccepted)) {
    if (/^D-\d{3}$/.test(ref) && workspace.decisions.has(ref)) continue;
    if (/^P-\d{3}$/.test(ref) && workspace.adoptedProposals.has(ref)) continue;
    blockers.push({
      kind: "proposal",
      ref,
      reason: `${ref} must be accepted before this work can begin`,
    });
  }
  return blockers;
}

function projectComplete(workspace: Workspace, projectId: string): boolean {
  const project = workspace.projects.get(projectId);
  return Boolean(project && project.data.status === "complete");
}

export function deriveBlockers(workspace: Workspace, issue: IssueRecord): Blocker[] {
  const blockers: Blocker[] = [];
  for (const dep of issue.dependsOn ?? []) {
    if (/^SIM-\d{4}$/.test(dep)) {
      const other = issueOf(workspace, dep);
      if (!other || other.status !== "done") {
        blockers.push({
          kind: "dependency",
          ref: dep,
          reason: `${dep} is not done`,
        });
      }
      continue;
    }
    if (/^PROJ-[a-z0-9-]+$/.test(dep) && !projectComplete(workspace, dep)) {
      blockers.push({
        kind: "project",
        ref: dep,
        reason: `${dep} is not director-accepted and complete`,
      });
    }
  }
  const parent = workspace.projects.get(issue.project);
  if (parent) {
    const dependsOn = stringList(parent.data.dependsOn);
    const parallelWith = new Set(stringList(parent.data.parallelWith));
    for (const dep of dependsOn) {
      if (parallelWith.has(dep)) continue;
      if (!projectComplete(workspace, dep)) {
        blockers.push({
          kind: "project",
          ref: dep,
          reason: `${issue.project} waits for ${dep} acceptance`,
        });
      }
    }
  }
  for (const note of openBlockerNotes(workspace, issue.id)) {
    blockers.push({
      kind: "note",
      ref: String(note.data.id),
      reason: `Open blocker note ${String(note.data.id)}`,
    });
  }
  blockers.push(...proposalBlocksIssue(workspace, issue));
  return blockers;
}

export function isBlocked(workspace: Workspace, issue: IssueRecord): boolean {
  return deriveBlockers(workspace, issue).length > 0;
}

export function relatedIds(workspace: Workspace, issueId: string) {
  const notes = [...workspace.notes.values()]
    .filter((note) =>
      Array.isArray(note.data.relatesTo)
        ? (note.data.relatesTo as string[]).includes(issueId)
        : false,
    )
    .map((note) => String(note.data.id))
    .sort();
  const evidence = [...workspace.evidence.values()]
    .filter((item) => item.data.issue === issueId)
    .map((item) => String(item.data.id))
    .sort();
  const reviews = [...workspace.reviews.values()]
    .filter((item) => item.data.issue === issueId)
    .map((item) => String(item.data.id))
    .sort();
  return { notes, evidence, reviews };
}

export function latestReview(workspace: Workspace, issueId: string) {
  const reviews = [...workspace.reviews.values()]
    .filter((item) => item.data.issue === issueId)
    .sort((a, b) => String(a.data.created).localeCompare(String(b.data.created)));
  return reviews.at(-1) ?? null;
}

export function issueSummary(workspace: Workspace, issue: IssueRecord) {
  return {
    id: issue.id,
    title: issue.title,
    project: issue.project,
    status: issue.status,
    priority: issue.priority,
    type: issue.type,
    assignee: issue.assignee,
    claimedBy: issue.claimedBy,
    revision: issue.revision,
    verification: issue.verification,
    capabilities: issue.capabilities,
    blocked: isBlocked(workspace, issue),
  };
}

export function canAccept(
  verification: IssueRecord["verification"],
  authority: string,
  reviewerId: string,
  claimedBy: string | null,
): boolean {
  switch (verification) {
    case "validation":
      return authority === "advisory" || authority === "director" || authority === "none";
    case "automated":
      return authority === "advisory" || authority === "director";
    case "independent":
      return (
        (authority === "advisory" || authority === "director") &&
        reviewerId !== claimedBy
      );
    case "director":
      return authority === "director";
    default:
      return assertNever(verification, "Unknown verification level");
  }
}
