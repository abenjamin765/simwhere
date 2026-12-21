import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  canAccept,
  deriveBlockers,
  isBlocked,
  issueSummary,
  latestReview,
  relatedIds,
} from "./derived.ts";
import { err, isRecord, ok } from "./envelope.ts";
import { loadWorkspace, nextId } from "./load.ts";
import { detectCycle, resolveRef } from "./refs.ts";
import type {
  ContextDetail,
  ContributorRecord,
  EvidenceKind,
  GapKind,
  IssueRecord,
  NoteKind,
  ProjectRecord,
  Result,
  ReviewVerdict,
  Workspace,
} from "./types.ts";
import { CONTEXT_DETAILS, GAP_KINDS, assertNever } from "./types.ts";
import { validateRecord, validateWorkspace } from "./validate.ts";
import { kindDir, nowIso, today, writeRecord, writeRecordsAtomic } from "./write.ts";

export interface LibraryOptions {
  repoRoot?: string;
}

function workspaceOf(options: LibraryOptions = {}): Workspace {
  return loadWorkspace(options.repoRoot);
}

function asIssue(workspace: Workspace, id: string): IssueRecord | null {
  const record = workspace.issues.get(id);
  return record ? (record.data as unknown as IssueRecord) : null;
}

function asProject(workspace: Workspace, id: string): ProjectRecord | null {
  const record = workspace.projects.get(id);
  return record ? (record.data as unknown as ProjectRecord) : null;
}

function asContributor(workspace: Workspace, id: string): ContributorRecord | null {
  const record = workspace.contributors.get(id);
  return record ? (record.data as unknown as ContributorRecord) : null;
}

function requireActor(workspace: Workspace, actorId: unknown): Result<ContributorRecord> {
  if (typeof actorId !== "string" || !actorId) {
    return err("unauthorized", "A known actorId is required");
  }
  const actor = asContributor(workspace, actorId);
  if (!actor) return err("not_found", `Contributor ${actorId} was not found`, { id: actorId });
  return ok(actor);
}

function requirePlanner(workspace: Workspace, actorId: unknown): Result<ContributorRecord> {
  const actor = requireActor(workspace, actorId);
  if (!actor.ok) return actor;
  if (actor.data.reviewAuthority !== "director") {
    return err("unauthorized", "Only a planner or director may perform this operation");
  }
  return actor;
}

function requireDirector(workspace: Workspace, actorId: unknown): Result<ContributorRecord> {
  const actor = requireActor(workspace, actorId);
  if (!actor.ok) return actor;
  if (actor.data.reviewAuthority !== "director") {
    return err("unauthorized", "Only the director may perform this operation");
  }
  return actor;
}

function currentAcceptance(workspace: Workspace, issue: IssueRecord): boolean {
  if (issue.status !== "done") return false;
  return [...workspace.reviews.values()].some((review) => {
    return (
      review.data.issue === issue.id &&
      review.data.verdict === "accept" &&
      review.data.submissionRevisionUnknown !== true &&
      review.data.submissionRevision === issue.revision - 1
    );
  });
}

function requireIssue(workspace: Workspace, id: string): Result<IssueRecord> {
  const issue = asIssue(workspace, id);
  if (!issue) return err("not_found", `Issue ${id} was not found`, { id });
  return ok(issue);
}

function checkRevision(issue: IssueRecord, expectedRevision: unknown): Result<true> {
  if (typeof expectedRevision !== "number") {
    return err("validation_failed", "expectedRevision is required for issue mutations");
  }
  if (issue.revision !== expectedRevision) {
    return err(
      "revision_conflict",
      `Issue ${issue.id} is at revision ${issue.revision}, not ${expectedRevision}.`,
      { id: issue.id, expectedRevision, actualRevision: issue.revision },
    );
  }
  return ok(true);
}

function saveIssue(workspace: Workspace, issue: IssueRecord, body: string): void {
  const path = join(workspace.workshopRoot, "issues", `${issue.id}.mdx`);
  writeRecord(path, "issue", issue as unknown as Record<string, unknown>, body);
}

function bump(issue: IssueRecord): IssueRecord {
  return { ...issue, revision: issue.revision + 1, updated: today() };
}

function idempotencyPath(workspace: Workspace): string {
  return join(workspace.repoRoot, "workshop/data/idempotency.json");
}

function readIdempotency(workspace: Workspace): Record<string, string> {
  const path = idempotencyPath(workspace);
  if (!existsSync(path)) return {};
  return JSON.parse(readFileSync(path, "utf8")) as Record<string, string>;
}

function writeIdempotency(workspace: Workspace, data: Record<string, string>): void {
  writeFileSync(idempotencyPath(workspace), `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function issueBody(workspace: Workspace, id: string): string {
  return workspace.issues.get(id)?.body ?? "";
}

export function listProjects(
  input: { status?: string } = {},
  options: LibraryOptions = {},
): Result<{ projects: Array<Record<string, unknown>> }> {
  const workspace = workspaceOf(options);
  const projects = [...workspace.projects.values()]
    .map((record) => record.data as unknown as ProjectRecord)
    .filter((project) => (input.status ? project.status === input.status : true))
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((project) => ({
      id: project.id,
      title: project.title,
      status: project.status,
      milestone: project.milestone,
    }));
  return ok({ projects });
}

export function getProject(
  input: { id: string },
  options: LibraryOptions = {},
): Result<Record<string, unknown>> {
  const workspace = workspaceOf(options);
  const record = workspace.projects.get(input.id);
  if (!record) return err("not_found", `Project ${input.id} was not found`, { id: input.id });
  const issueIds = [...workspace.issues.values()]
    .filter((issue) => issue.data.project === input.id)
    .map((issue) => String(issue.data.id))
    .sort();
  return ok({ ...record.data, body: record.body, issueIds });
}

export function listIssues(
  input: {
    project?: string;
    status?: string;
    assignee?: string;
    capability?: string;
    blocked?: boolean;
  } = {},
  options: LibraryOptions = {},
): Result<{ issues: ReturnType<typeof issueSummary>[] }> {
  const workspace = workspaceOf(options);
  const issues = [...workspace.issues.values()]
    .map((record) => record.data as unknown as IssueRecord)
    .filter((issue) => (input.project ? issue.project === input.project : true))
    .filter((issue) => (input.status ? issue.status === input.status : true))
    .filter((issue) =>
      input.assignee ? issue.assignee === input.assignee || issue.claimedBy === input.assignee : true,
    )
    .filter((issue) => (input.capability ? issue.capabilities.includes(input.capability) : true))
    .filter((issue) =>
      typeof input.blocked === "boolean" ? isBlocked(workspace, issue) === input.blocked : true,
    )
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((issue) => issueSummary(workspace, issue));
  return ok({ issues });
}

export function getIssue(
  input: { id: string },
  options: LibraryOptions = {},
): Result<Record<string, unknown>> {
  const workspace = workspaceOf(options);
  const record = workspace.issues.get(input.id);
  if (!record) return err("not_found", `Issue ${input.id} was not found`, { id: input.id });
  const issue = record.data as unknown as IssueRecord;
  return ok({
    ...issue,
    body: record.body,
    blocked: isBlocked(workspace, issue),
    blockers: deriveBlockers(workspace, issue),
    related: relatedIds(workspace, issue.id),
    currentAcceptance: currentAcceptance(workspace, issue),
  });
}

export function getReadyWork(
  input: { contributorId: string; capabilities?: string[] },
  options: LibraryOptions = {},
): Result<{ issues: ReturnType<typeof issueSummary>[] }> {
  const workspace = workspaceOf(options);
  const contributor = asContributor(workspace, input.contributorId);
  if (!contributor) {
    return err("not_found", `Contributor ${input.contributorId} was not found`, {
      id: input.contributorId,
    });
  }
  const caps = new Set(input.capabilities ?? contributor.capabilities);
  const issues = [...workspace.issues.values()]
    .map((record) => record.data as unknown as IssueRecord)
    .filter((issue) => issue.status === "ready")
    .filter((issue) => issue.claimedBy === null)
    .filter((issue) => !isBlocked(workspace, issue))
    .filter((issue) => issue.capabilities.every((capability) => caps.has(capability)))
    .filter((issue) => !issue.assignee || issue.assignee === input.contributorId)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((issue) => issueSummary(workspace, issue));
  return ok({ issues });
}

export function getDependencies(
  input: { id: string },
  options: LibraryOptions = {},
): Result<{ dependsOn: Array<{ id: string; status: string | null; blocked: boolean }> }> {
  const workspace = workspaceOf(options);
  const issue = asIssue(workspace, input.id);
  const project = asProject(workspace, input.id);
  if (!issue && !project) return err("not_found", `${input.id} was not found`, { id: input.id });
  const ids = issue ? issue.dependsOn : (project?.dependsOn ?? []);
  const dependsOn = ids.map((id) => {
    const depIssue = asIssue(workspace, id);
    const depProject = asProject(workspace, id);
    return {
      id,
      status: depIssue?.status ?? depProject?.status ?? null,
      blocked: depIssue ? isBlocked(workspace, depIssue) : false,
    };
  });
  return ok({ dependsOn });
}

export function listContributors(
  _input: Record<string, unknown> = {},
  options: LibraryOptions = {},
): Result<{ contributors: Array<Record<string, unknown>> }> {
  const workspace = workspaceOf(options);
  const contributors = [...workspace.contributors.values()]
    .map((record) => ({
      id: record.data.id,
      title: record.data.title,
      kind: record.data.kind,
      status: record.data.status,
      capabilities: record.data.capabilities,
      reviewAuthority: record.data.reviewAuthority,
    }))
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));
  return ok({ contributors });
}

export function getContext(
  input: { id: string; detail?: ContextDetail },
  options: LibraryOptions = {},
): Result<Record<string, unknown>> {
  const workspace = workspaceOf(options);
  const detail = input.detail ?? "standard";
  if (!CONTEXT_DETAILS.includes(detail)) {
    return err("validation_failed", `Unknown detail level ${detail}`);
  }
  const issueResult = getIssue({ id: input.id }, options);
  if (!issueResult.ok) return issueResult;
  const issue = asIssue(workspace, input.id);
  if (!issue) return err("not_found", `Issue ${input.id} was not found`);
  const project = getProject({ id: issue.project }, options);
  const requirements = issue.requirements.map((ref) => {
    const resolved = resolveRef(workspace, ref, detail);
    return {
      ref,
      authority: resolved.authority,
      title: resolved.title ?? ref,
      excerpt: detail === "brief" ? undefined : resolved.excerpt,
      source: ref,
    };
  });
  const related = relatedIds(workspace, issue.id);
  const notes = related.notes.map((id) => {
    const note = workspace.notes.get(id);
    return {
      id,
      kind: note?.data.kind,
      title: note?.data.title,
      excerpt: detail === "brief" ? undefined : note?.body.slice(0, 280),
    };
  });
  const evidence = related.evidence.map((id) => {
    const item = workspace.evidence.get(id);
    return { id, kind: item?.data.kind, title: item?.data.title };
  });
  return ok({
    issue: issueResult.data,
    project: project.ok ? project.data : null,
    requirements,
    decisions: [
      ...issue.requirements
        .filter((ref) => /^[DP]-\d{3}$/.test(ref))
        .map((id) => ({
          id,
          authority: resolveRef(workspace, id).authority,
          role: "context",
        })),
      ...issue.resolves.map((id) => ({
        id,
        authority: resolveRef(workspace, id).authority,
        role: "resolves",
      })),
      ...issue.requiresAccepted.map((id) => ({
        id,
        authority: resolveRef(workspace, id).authority,
        role: "requiresAccepted",
      })),
    ],
    resolves: issue.resolves,
    requiresAccepted: issue.requiresAccepted,
    invariants: issue.requirements.filter((ref) => /^I(?:[1-9]|1[0-5])$/.test(ref)),
    dependencies: issue.dependsOn.map((id) => {
      const dep = asIssue(workspace, id);
      const project = asProject(workspace, id);
      return {
        id,
        status: dep?.status ?? project?.status ?? null,
        blocked: dep ? isBlocked(workspace, dep) : project ? project.status !== "complete" : true,
      };
    }),
    evidence,
    notes: detail === "brief" ? notes.slice(-3) : notes,
    blockers: deriveBlockers(workspace, issue),
    authorityOrder: [
      "AGENTS.md",
      "handbook",
      "decisions",
      "issue",
      "project",
      "evidence",
      "notes",
      "proposals",
    ],
  });
}

export function createIssue(
  input: Record<string, unknown>,
  options: LibraryOptions = {},
): Result<Record<string, unknown>> {
  const workspace = workspaceOf(options);
  const planner = requirePlanner(workspace, input.actorId);
  if (!planner.ok) return planner;
  const id =
    typeof input.id === "string" && input.id
      ? input.id
      : nextId("SIM", workspace.issues.keys());
  if (workspace.issues.has(id)) {
    return err("validation_failed", `Issue ${id} already exists`, { id });
  }
  const issue: IssueRecord = {
    id,
    title: String(input.title ?? ""),
    ...(typeof input.description === "string" ? { description: input.description } : {}),
    project: String(input.project ?? ""),
    status: (input.status as IssueRecord["status"]) ?? "backlog",
    priority: (input.priority as IssueRecord["priority"]) ?? "normal",
    type: (input.type as IssueRecord["type"]) ?? "engineering",
    assignee: (input.assignee as string | null) ?? null,
    claimedBy: null,
    claimedAt: null,
    claimRevision: null,
    revision: 1,
    requirements: Array.isArray(input.requirements) ? (input.requirements as string[]) : [],
    resolves: Array.isArray(input.resolves) ? (input.resolves as string[]) : [],
    requiresAccepted: Array.isArray(input.requiresAccepted)
      ? (input.requiresAccepted as string[])
      : [],
    dependsOn: Array.isArray(input.dependsOn) ? (input.dependsOn as string[]) : [],
    capabilities: Array.isArray(input.capabilities) ? (input.capabilities as string[]) : [],
    paths: Array.isArray(input.paths) ? (input.paths as string[]) : [],
    verification: (input.verification as IssueRecord["verification"]) ?? "validation",
    created: today(),
    updated: today(),
  };
  const body =
    typeof input.body === "string"
      ? input.body
      : `## Objective\n\n${issue.title}\n\n## Context\n\nCreated through Workshop tools.\n\n## Scope\n\nAs stated in the objective.\n\n## Out of scope\n\nAnything not named in scope.\n\n## Invariants\n\nHandbook Decided items remain authoritative.\n\n## Acceptance criteria\n\n- The objective is demonstrated.\n\n## Required evidence\n\nA note describing what was observed.\n`;
  if (issue.status !== "backlog" && issue.status !== "ready") {
    return err("illegal_transition", "create_issue may only create backlog or ready issues");
  }
  const schemaErrors = validateRecord(workspace, "issue", issue as unknown as Record<string, unknown>);
  if (schemaErrors.length > 0) {
    return err("validation_failed", schemaErrors.join("; "), { errors: schemaErrors });
  }
  if (!workspace.projects.has(issue.project)) {
    return err("reference_unresolved", `Project ${issue.project} does not exist`);
  }
  for (const ref of [
    ...issue.requirements,
    ...issue.dependsOn,
    ...issue.resolves,
    ...issue.requiresAccepted,
  ]) {
    if (!resolveRef(workspace, ref).ok) {
      return err("reference_unresolved", `Unresolved reference ${ref}`, { ref });
    }
  }
  const deps = new Map<string, string[]>();
  for (const record of workspace.issues.values()) {
    deps.set(
      String(record.data.id),
      ((record.data.dependsOn as string[]) ?? []).filter((dep) => dep.startsWith("SIM-")),
    );
  }
  deps.set(
    issue.id,
    issue.dependsOn.filter((dep) => dep.startsWith("SIM-")),
  );
  const cycle = detectCycle(deps);
  if (cycle) return err("cycle_detected", `Issue dependency cycle: ${cycle.join(" → ")}`);
  saveIssue(workspace, issue, body);
  return ok({ id: issue.id, status: issue.status, revision: issue.revision });
}

export function createProject(
  input: Record<string, unknown>,
  options: LibraryOptions = {},
): Result<Record<string, unknown>> {
  const workspace = workspaceOf(options);
  const planner = requirePlanner(workspace, input.actorId);
  if (!planner.ok) return planner;
  const id = String(input.id ?? "");
  if (!id) return err("validation_failed", "Project id is required");
  if (workspace.projects.has(id)) {
    return err("validation_failed", `Project ${id} already exists`, { id });
  }
  const project: ProjectRecord = {
    id,
    title: String(input.title ?? ""),
    ...(typeof input.description === "string" ? { description: input.description } : {}),
    status: (input.status as ProjectRecord["status"]) ?? "proposed",
    milestone: (input.milestone as string | null) ?? null,
    requirements: Array.isArray(input.requirements) ? (input.requirements as string[]) : [],
    dependsOn: Array.isArray(input.dependsOn) ? (input.dependsOn as string[]) : [],
    parallelWith: Array.isArray(input.parallelWith) ? (input.parallelWith as string[]) : [],
    openDecisions: Array.isArray(input.openDecisions) ? (input.openDecisions as string[]) : [],
    created: today(),
    updated: today(),
  };
  const schemaErrors = validateRecord(
    workspace,
    "project",
    project as unknown as Record<string, unknown>,
  );
  if (schemaErrors.length > 0) {
    return err("validation_failed", schemaErrors.join("; "), { errors: schemaErrors });
  }
  const body =
    typeof input.body === "string"
      ? input.body
      : `## Objective\n\n${project.title}\n\n## Committed scope\n\nNone yet.\n\n## Exclusions\n\nNone recorded.\n\n## Acceptance\n\nDirector acceptance of the demonstration.\n\n## Readiness\n\nNot started.\n`;
  writeRecord(
    join(workspace.workshopRoot, "projects", `${id}.mdx`),
    "project",
    project as unknown as Record<string, unknown>,
    body,
  );
  return ok({ id });
}

export function updateIssue(
  input: { id: string; expectedRevision: number; patch: Record<string, unknown>; actorId?: string },
  options: LibraryOptions = {},
): Result<Record<string, unknown>> {
  const workspace = workspaceOf(options);
  const loaded = requireIssue(workspace, input.id);
  if (!loaded.ok) return loaded;
  const revision = checkRevision(loaded.data, input.expectedRevision);
  if (!revision.ok) return revision;
  const planner = requirePlanner(workspace, input.actorId);
  if (!planner.ok) return planner;
  const patch = input.patch ?? {};
  if (patch.status === "done" || patch.status === "cancelled") {
    return err("illegal_transition", "update_issue cannot set status to done or cancelled");
  }
  if ("claimedBy" in patch || "claimedAt" in patch || "claimRevision" in patch) {
    return err("unauthorized", "Claim fields change only through claim_issue or release_issue");
  }
  const next = bump({ ...loaded.data, ...patch, id: loaded.data.id } as IssueRecord);
  if (loaded.data.project === "PROJ-the-valley" && Array.isArray(patch.requirements)) {
    for (const ref of patch.requirements as string[]) {
      if (/^P-\d{3}$/.test(ref) && !workspace.adoptedProposals.has(ref)) {
        return err("unauthorized", "Cannot expand Valley scope with an unadopted proposal");
      }
    }
  }
  const schemaErrors = validateRecord(workspace, "issue", next as unknown as Record<string, unknown>);
  if (schemaErrors.length > 0) {
    return err("validation_failed", schemaErrors.join("; "), { errors: schemaErrors });
  }
  for (const ref of [
    ...next.requirements,
    ...next.dependsOn,
    ...next.resolves,
    ...next.requiresAccepted,
  ]) {
    if (!resolveRef(workspace, ref).ok) {
      return err("reference_unresolved", `Unresolved reference ${ref}`, { ref });
    }
  }
  const deps = new Map<string, string[]>();
  for (const record of workspace.issues.values()) {
    const id = String(record.data.id);
    deps.set(
      id,
      id === next.id
        ? next.dependsOn.filter((dep) => dep.startsWith("SIM-"))
        : ((record.data.dependsOn as string[]) ?? []).filter((dep) => dep.startsWith("SIM-")),
    );
  }
  const cycle = detectCycle(deps);
  if (cycle) return err("cycle_detected", `Issue dependency cycle: ${cycle.join(" → ")}`);
  const body = typeof patch.body === "string" ? patch.body : issueBody(workspace, next.id);
  const { body: _ignored, ...stored } = next as IssueRecord & { body?: string };
  saveIssue(workspace, stored, body);
  return ok({ id: next.id, status: next.status, revision: next.revision });
}

export function claimIssue(
  input: { id: string; contributorId: string; expectedRevision: number },
  options: LibraryOptions = {},
): Result<Record<string, unknown>> {
  const workspace = workspaceOf(options);
  const loaded = requireIssue(workspace, input.id);
  if (!loaded.ok) return loaded;
  const issue = loaded.data;
  if (issue.status === "in_progress" && issue.claimedBy === input.contributorId) {
    return ok({ id: issue.id, status: issue.status, revision: issue.revision, claimedBy: issue.claimedBy });
  }
  const revision = checkRevision(issue, input.expectedRevision);
  if (!revision.ok) return revision;
  if (issue.claimedBy) {
    return err("already_claimed", `Issue ${issue.id} is already claimed by ${issue.claimedBy}`, {
      claimedBy: issue.claimedBy,
    });
  }
  if (issue.status !== "ready") {
    return err("illegal_transition", `Issue ${issue.id} is ${issue.status}, not ready`);
  }
  if (isBlocked(workspace, issue)) {
    return err("blocked", `Issue ${issue.id} is blocked`, {
      blockers: deriveBlockers(workspace, issue),
    });
  }
  const contributor = asContributor(workspace, input.contributorId);
  if (!contributor) {
    return err("unauthorized", `Contributor ${input.contributorId} was not found`);
  }
  if (issue.assignee && issue.assignee !== input.contributorId) {
    return err("unauthorized", `Issue ${issue.id} is assigned to ${issue.assignee}`);
  }
  const next = bump({
    ...issue,
    status: "in_progress",
    claimedBy: input.contributorId,
    claimedAt: nowIso(),
    claimRevision: issue.revision,
  });
  saveIssue(workspace, next, issueBody(workspace, issue.id));
  return ok({
    id: next.id,
    status: next.status,
    revision: next.revision,
    claimedBy: next.claimedBy,
  });
}

export function releaseIssue(
  input: {
    id: string;
    contributorId: string;
    expectedRevision: number;
    note?: string;
  },
  options: LibraryOptions = {},
): Result<Record<string, unknown>> {
  const workspace = workspaceOf(options);
  const loaded = requireIssue(workspace, input.id);
  if (!loaded.ok) return loaded;
  const revision = checkRevision(loaded.data, input.expectedRevision);
  if (!revision.ok) return revision;
  const actor = asContributor(workspace, input.contributorId);
  if (!actor) return err("not_found", `Contributor ${input.contributorId} was not found`);
  if (loaded.data.claimedBy !== input.contributorId && actor.reviewAuthority !== "director") {
    return err("unauthorized", "Only the claimant or director may release this issue");
  }
  if (loaded.data.status !== "in_progress" && loaded.data.status !== "review") {
    return err("illegal_transition", `Cannot release an issue in ${loaded.data.status}`);
  }
  if (input.note) {
    const noted = addNote(
      {
        kind: "handoff",
        author: input.contributorId,
        relatesTo: [input.id],
        body: input.note,
        title: `Handoff for ${input.id}`,
      },
      options,
    );
    if (!noted.ok) return noted;
  }
  const next = bump({
    ...loaded.data,
    status: "ready",
    claimedBy: null,
    claimedAt: null,
    claimRevision: null,
  });
  saveIssue(workspace, next, issueBody(workspace, loaded.data.id));
  return ok({ id: next.id, status: next.status, revision: next.revision });
}

export function addNote(
  input: {
    kind: NoteKind;
    author: string;
    relatesTo: string[];
    body: string;
    title?: string;
    resolves?: string | null;
    idempotencyKey?: string;
  },
  options: LibraryOptions = {},
): Result<Record<string, unknown>> {
  const workspace = workspaceOf(options);
  if (input.idempotencyKey) {
    const existing = readIdempotency(workspace)[input.idempotencyKey];
    if (existing && workspace.notes.has(existing)) {
      return ok({ id: existing, idempotent: true });
    }
  }
  const author = requireActor(workspace, input.author);
  if (!author.ok) return author;
  for (const ref of input.relatesTo) {
    if (!resolveRef(workspace, ref).ok) {
      return err("reference_unresolved", `Note relatesTo unresolved ${ref}`, { ref });
    }
  }
  let resolves: string | null = null;
  if (input.kind === "blocker-resolution") {
    if (typeof input.resolves !== "string") {
      return err("validation_failed", "blocker-resolution notes must name the original blocker");
    }
    const original = workspace.notes.get(input.resolves);
    if (!original || original.data.kind !== "blocker") {
      return err("reference_unresolved", `Note ${input.resolves} is not an existing blocker`);
    }
    const relatedIssue = input.relatesTo.find((ref) => workspace.issues.has(ref));
    const issue = relatedIssue ? asIssue(workspace, relatedIssue) : null;
    const mayResolve =
      author.data.reviewAuthority === "director" ||
      (issue !== null && issue.claimedBy === input.author);
    if (!mayResolve) {
      return err("unauthorized", "Only the director, planner, or claimant may resolve a blocker");
    }
    resolves = input.resolves;
  } else if (input.resolves) {
    return err("validation_failed", "Only blocker-resolution notes may set resolves");
  }
  const id = nextId("NOTE", workspace.notes.keys());
  const data = {
    id,
    title: input.title ?? `${input.kind} note`,
    kind: input.kind,
    author: input.author,
    created: today(),
    relatesTo: input.relatesTo,
    resolves,
    authority: "note" as const,
  };
  const schemaErrors = validateRecord(workspace, "note", data);
  if (schemaErrors.length > 0) {
    return err("validation_failed", schemaErrors.join("; "), { errors: schemaErrors });
  }
  writeRecord(
    join(workspace.workshopRoot, kindDir("note"), `${id}.mdx`),
    "note",
    data,
    input.body,
  );
  if (input.idempotencyKey) {
    const keys = readIdempotency(workspace);
    keys[input.idempotencyKey] = id;
    writeIdempotency(workspace, keys);
  }
  return ok({ id });
}

export function addEvidence(
  input: {
    kind: EvidenceKind;
    issue: string;
    requirements?: string[];
    acceptanceCriteria?: string[];
    artifactRefs: string[];
    method: string;
    performer: string;
    observed: string;
    limitations: string;
    title?: string;
    revision?: string | null;
    revisionUnknown?: boolean;
  },
  options: LibraryOptions = {},
): Result<Record<string, unknown>> {
  const workspace = workspaceOf(options);
  if (!workspace.issues.has(input.issue)) {
    return err("not_found", `Issue ${input.issue} was not found`);
  }
  const performer = requireActor(workspace, input.performer);
  if (!performer.ok) return performer;
  if ((!input.artifactRefs || input.artifactRefs.length === 0) && !input.method.trim()) {
    return err("validation_failed", "Evidence needs an artifact or an observation method (W8)");
  }
  if (!input.observed.trim()) {
    return err("validation_failed", "Evidence must record what was observed");
  }
  for (const ref of input.artifactRefs) {
    if (!resolveRef(workspace, ref).ok) {
      return err("reference_unresolved", `Evidence artifact ${ref} does not exist`, { ref });
    }
  }
  const hasRevision = typeof input.revision === "string" && input.revision.length > 0;
  if (input.revisionUnknown === false && !hasRevision) {
    return err("validation_failed", "A known artifact revision must be supplied; do not invent one");
  }
  if (input.revisionUnknown === true && hasRevision) {
    return err("validation_failed", "An unknown revision must remain null");
  }
  const revisionUnknown = input.revisionUnknown ?? !hasRevision;
  const id = nextId("EV", workspace.evidence.keys());
  const data = {
    id,
    title: input.title ?? `Evidence for ${input.issue}`,
    kind: input.kind,
    issue: input.issue,
    requirements: input.requirements ?? [],
    acceptanceCriteria: input.acceptanceCriteria ?? [],
    artifactRefs: input.artifactRefs,
    revision: revisionUnknown ? null : String(input.revision),
    revisionUnknown,
    method: input.method,
    performer: input.performer,
    created: today(),
  };
  const schemaErrors = validateRecord(workspace, "evidence", data);
  if (schemaErrors.length > 0) {
    return err("validation_failed", schemaErrors.join("; "), { errors: schemaErrors });
  }
  const body = `## Observed\n\n${input.observed}\n\n## Limitations\n\n${input.limitations}\n`;
  writeRecord(
    join(workspace.workshopRoot, kindDir("evidence"), `${id}.mdx`),
    "evidence",
    data,
    body,
  );
  return ok({ id });
}

export function submitForReview(
  input: { id: string; contributorId: string; expectedRevision: number },
  options: LibraryOptions = {},
): Result<Record<string, unknown>> {
  const workspace = workspaceOf(options);
  const loaded = requireIssue(workspace, input.id);
  if (!loaded.ok) return loaded;
  const revision = checkRevision(loaded.data, input.expectedRevision);
  if (!revision.ok) return revision;
  if (loaded.data.status !== "in_progress") {
    return err("illegal_transition", `Issue ${input.id} is ${loaded.data.status}, not in_progress`);
  }
  if (loaded.data.claimedBy !== input.contributorId) {
    return err("unauthorized", "Only the claimant may submit for review");
  }
  const related = relatedIds(workspace, input.id);
  if (related.evidence.length === 0) {
    return err("missing_evidence", `Issue ${input.id} has no evidence records`);
  }
  const next = bump({ ...loaded.data, status: "review" });
  saveIssue(workspace, next, issueBody(workspace, input.id));
  return ok({ id: next.id, status: next.status, revision: next.revision });
}

export function recordReview(
  input: {
    issue: string;
    reviewer: string;
    verdict: ReviewVerdict;
    findings: string;
    evidenceConsidered: string[];
    expectedRevision: number;
    submissionRevision: number;
    returnTo?: "in_progress" | "ready" | "cancelled";
  },
  options: LibraryOptions = {},
): Result<Record<string, unknown>> {
  const workspace = workspaceOf(options);
  const loaded = requireIssue(workspace, input.issue);
  if (!loaded.ok) return loaded;
  const revision = checkRevision(loaded.data, input.expectedRevision);
  if (!revision.ok) return revision;
  if (loaded.data.status !== "review") {
    return err("illegal_transition", `Issue ${input.issue} is not in review`);
  }
  if (typeof input.submissionRevision !== "number") {
    return err("validation_failed", "submissionRevision is required");
  }
  if (input.submissionRevision !== loaded.data.revision) {
    return err("validation_failed", "submissionRevision is not the current submission", {
      submissionRevision: input.submissionRevision,
      currentRevision: loaded.data.revision,
    });
  }
  const reviewer = asContributor(workspace, input.reviewer);
  if (!reviewer) return err("not_found", `Reviewer ${input.reviewer} was not found`);
  if (reviewer.reviewAuthority === "none") {
    return err("unauthorized", `${reviewer.id} does not have review authority`);
  }
  for (const evidenceId of input.evidenceConsidered) {
    if (!workspace.evidence.has(evidenceId)) {
      return err("reference_unresolved", `Review cites missing evidence ${evidenceId}`);
    }
  }
  if (input.returnTo === "cancelled") {
    return err("illegal_transition", "Cancellation is a director-only cancel_issue operation");
  }

  let nextStatus = loaded.data.status;
  let claimedBy = loaded.data.claimedBy;
  let claimedAt = loaded.data.claimedAt;
  let claimRevision = loaded.data.claimRevision;

  switch (input.verdict) {
    case "accept": {
      if (
        !canAccept(
          loaded.data.verification,
          reviewer.reviewAuthority,
          reviewer.id,
          loaded.data.claimedBy,
        )
      ) {
        return err(
          "unauthorized",
          `${reviewer.id} cannot accept verification level ${loaded.data.verification}`,
        );
      }
      nextStatus = "done";
      claimedBy = null;
      claimedAt = null;
      claimRevision = null;
      break;
    }
    case "request-changes":
    case "reject": {
      const target = input.returnTo ?? (loaded.data.claimedBy ? "in_progress" : "ready");
      if (target !== "in_progress" && target !== "ready") {
        return err("illegal_transition", "reject and request-changes return work to in_progress or ready");
      }
      nextStatus = target;
      if (target === "ready") {
        claimedBy = null;
        claimedAt = null;
        claimRevision = null;
      }
      break;
    }
    case "needs-director": {
      nextStatus = "review";
      break;
    }
    default:
      return assertNever(input.verdict, "Unknown review verdict");
  }

  const id = nextId("REV", workspace.reviews.keys());
  const data = {
    id,
    title: `Review of ${input.issue}`,
    issue: input.issue,
    reviewer: input.reviewer,
    created: today(),
    verdict: input.verdict,
    evidenceConsidered: input.evidenceConsidered,
    submissionRevision: input.submissionRevision,
    submissionRevisionUnknown: false,
  };
  const schemaErrors = validateRecord(workspace, "review", data);
  if (schemaErrors.length > 0) {
    return err("validation_failed", schemaErrors.join("; "), { errors: schemaErrors });
  }
  const next = bump({
    ...loaded.data,
    status: nextStatus,
    claimedBy,
    claimedAt,
    claimRevision,
  });
  writeRecordsAtomic(workspace.repoRoot, [
    {
      path: join(workspace.workshopRoot, kindDir("review"), `${id}.mdx`),
      kind: "review",
      data,
      body: `## Findings\n\n${input.findings}\n`,
    },
    {
      path: join(workspace.workshopRoot, "issues", `${next.id}.mdx`),
      kind: "issue",
      data: next as unknown as Record<string, unknown>,
      body: issueBody(workspace, input.issue),
    },
  ]);
  return ok({ id, issue: next.id, status: next.status, revision: next.revision, verdict: input.verdict });
}

export function reopenIssue(
  input: { id: string; directorId: string; reason: string; expectedRevision: number },
  options: LibraryOptions = {},
): Result<Record<string, unknown>> {
  const workspace = workspaceOf(options);
  const loaded = requireIssue(workspace, input.id);
  if (!loaded.ok) return loaded;
  const revision = checkRevision(loaded.data, input.expectedRevision);
  if (!revision.ok) return revision;
  const director = asContributor(workspace, input.directorId);
  if (!director || director.reviewAuthority !== "director") {
    return err("unauthorized", "Only the director may reopen an issue");
  }
  if (loaded.data.status !== "done") {
    return err("illegal_transition", "Only done issues can be reopened");
  }
  const noted = addNote(
    {
      kind: "director-feedback",
      author: input.directorId,
      relatesTo: [input.id],
      title: `Reopened ${input.id}`,
      body: input.reason,
    },
    options,
  );
  if (!noted.ok) return noted;
  const next = bump({
    ...loaded.data,
    status: "ready",
    claimedBy: null,
    claimedAt: null,
    claimRevision: null,
  });
  saveIssue(workspace, next, issueBody(workspace, input.id));
  return ok({ id: next.id, status: next.status, revision: next.revision });
}

const REQUIRED_ISSUE_SECTIONS = [
  "## Objective",
  "## Context",
  "## Scope",
  "## Out of scope",
  "## Invariants",
  "## Acceptance criteria",
  "## Required evidence",
];

function saveProject(workspace: Workspace, project: ProjectRecord, body: string): void {
  writeRecord(
    join(workspace.workshopRoot, "projects", `${project.id}.mdx`),
    "project",
    project as unknown as Record<string, unknown>,
    body,
  );
}

export function updateProject(
  input: { id: string; actorId?: string; expectedRevision?: number; patch: Record<string, unknown> },
  options: LibraryOptions = {},
): Result<Record<string, unknown>> {
  const workspace = workspaceOf(options);
  const planner = requirePlanner(workspace, input.actorId);
  if (!planner.ok) return planner;
  const record = workspace.projects.get(input.id);
  if (!record) return err("not_found", `Project ${input.id} was not found`, { id: input.id });
  const patch = input.patch ?? {};
  if (patch.status === "complete") {
    return err("illegal_transition", "update_project cannot mark a project complete");
  }
  const current = record.data as unknown as ProjectRecord;
  const next: ProjectRecord = {
    ...current,
    ...patch,
    id: current.id,
    updated: today(),
  };
  if (current.id === "PROJ-the-valley" && Array.isArray(patch.requirements)) {
    for (const ref of patch.requirements as string[]) {
      if (/^P-\d{3}$/.test(ref) && !workspace.adoptedProposals.has(ref)) {
        return err("unauthorized", "Cannot expand Valley scope with an unadopted proposal");
      }
    }
  }
  const schemaErrors = validateRecord(
    workspace,
    "project",
    next as unknown as Record<string, unknown>,
  );
  if (schemaErrors.length > 0) {
    return err("validation_failed", schemaErrors.join("; "), { errors: schemaErrors });
  }
  for (const ref of [...next.requirements, ...next.dependsOn, ...(next.parallelWith ?? [])]) {
    if (!resolveRef(workspace, ref).ok) {
      return err("reference_unresolved", `Unresolved reference ${ref}`, { ref });
    }
  }
  for (const parallel of next.parallelWith ?? []) {
    if (!next.dependsOn.includes(parallel)) {
      return err("validation_failed", `parallelWith ${parallel} is not in dependsOn`);
    }
  }
  const body = typeof patch.body === "string" ? patch.body : record.body;
  const { body: _ignored, ...stored } = next as ProjectRecord & { body?: string };
  saveProject(workspace, stored, body);
  return ok({ id: next.id, status: next.status });
}

export function promoteIssue(
  input: { id: string; actorId?: string; expectedRevision: number },
  options: LibraryOptions = {},
): Result<Record<string, unknown>> {
  const workspace = workspaceOf(options);
  const loaded = requireIssue(workspace, input.id);
  if (!loaded.ok) return loaded;
  const revision = checkRevision(loaded.data, input.expectedRevision);
  if (!revision.ok) return revision;
  const planner = requirePlanner(workspace, input.actorId);
  if (!planner.ok) return planner;
  if (loaded.data.status !== "backlog") {
    return err("illegal_transition", `Issue ${input.id} is ${loaded.data.status}, not backlog`);
  }
  const body = issueBody(workspace, input.id);
  for (const section of REQUIRED_ISSUE_SECTIONS) {
    if (!body.includes(section)) {
      return err("validation_failed", `Issue ${input.id} cannot be promoted without ${section}`);
    }
  }
  if (loaded.data.requirements.length === 0 && loaded.data.type !== "documentation") {
    return err("validation_failed", `Issue ${input.id} cannot be promoted without requirements`);
  }
  const next = bump({ ...loaded.data, status: "ready" });
  saveIssue(workspace, next, body);
  return ok({ id: next.id, status: next.status, revision: next.revision });
}

export function cancelIssue(
  input: { id: string; directorId: string; reason: string; expectedRevision: number },
  options: LibraryOptions = {},
): Result<Record<string, unknown>> {
  const workspace = workspaceOf(options);
  const loaded = requireIssue(workspace, input.id);
  if (!loaded.ok) return loaded;
  const revision = checkRevision(loaded.data, input.expectedRevision);
  if (!revision.ok) return revision;
  const director = requireDirector(workspace, input.directorId);
  if (!director.ok) return director;
  if (loaded.data.status === "done" || loaded.data.status === "cancelled") {
    return err("illegal_transition", `Cannot cancel an issue in ${loaded.data.status}`);
  }
  if (!input.reason?.trim()) {
    return err("validation_failed", "cancel_issue requires a reason");
  }
  const noted = addNote(
    {
      kind: "director-feedback",
      author: input.directorId,
      relatesTo: [input.id],
      title: `Cancelled ${input.id}`,
      body: input.reason,
    },
    options,
  );
  if (!noted.ok) return noted;
  const next = bump({
    ...loaded.data,
    status: "cancelled",
    claimedBy: null,
    claimedAt: null,
    claimRevision: null,
  });
  saveIssue(workspace, next, issueBody(workspace, input.id));
  return ok({ id: next.id, status: next.status, revision: next.revision });
}

export function completeProject(
  input: {
    id: string;
    directorId: string;
    evidenceConsidered: string[];
    reason: string;
  },
  options: LibraryOptions = {},
): Result<Record<string, unknown>> {
  const workspace = workspaceOf(options);
  const director = requireDirector(workspace, input.directorId);
  if (!director.ok) return director;
  const record = workspace.projects.get(input.id);
  if (!record) return err("not_found", `Project ${input.id} was not found`, { id: input.id });
  const project = record.data as unknown as ProjectRecord;
  if (project.status === "complete") {
    return ok({ id: project.id, status: project.status });
  }
  if (!input.reason?.trim()) {
    return err("validation_failed", "complete_project requires a reason");
  }
  if (!Array.isArray(input.evidenceConsidered) || input.evidenceConsidered.length === 0) {
    return err(
      "missing_evidence",
      "A project cannot be completed from closed issues alone; director acceptance requires evidence",
    );
  }
  for (const evidenceId of input.evidenceConsidered) {
    const evidence = workspace.evidence.get(evidenceId);
    if (!evidence) {
      return err("reference_unresolved", `Project completion cites missing evidence ${evidenceId}`);
    }
    const issueId = String(evidence.data.issue ?? "");
    const issue = asIssue(workspace, issueId);
    if (!issue || issue.project !== project.id) {
      return err(
        "validation_failed",
        `Evidence ${evidenceId} does not belong to project ${project.id}`,
      );
    }
  }
  for (const dep of project.dependsOn ?? []) {
    const other = asProject(workspace, dep);
    if (!other || other.status !== "complete") {
      return err("blocked", `Project ${project.id} waits for ${dep} acceptance`);
    }
  }
  const next: ProjectRecord = { ...project, status: "complete", updated: today() };
  const noted = addNote(
    {
      kind: "director-feedback",
      author: input.directorId,
      relatesTo: [input.id],
      title: `Completed ${input.id}`,
      body: input.reason,
    },
    options,
  );
  if (!noted.ok) return noted;
  saveProject(workspace, next, record.body);
  return ok({ id: next.id, status: next.status });
}

export function validateWorkspaceOp(
  _input: Record<string, unknown> = {},
  options: LibraryOptions = {},
): Result<{ ok: boolean; errors: unknown[]; warnings: unknown[] }> {
  const workspace = workspaceOf(options);
  const result = validateWorkspace(workspace);
  return ok(result);
}

function acceptedRequirementCatalog(workspace: Workspace): Array<{ ref: string; title: string }> {
  const refs: Array<{ ref: string; title: string }> = [];
  for (const id of [...workspace.decisions].sort()) refs.push({ ref: id, title: id });
  for (const id of [...workspace.invariants].sort()) refs.push({ ref: id, title: id });
  for (const id of [...workspace.milestones].sort()) {
    refs.push({ ref: `roadmap:${id}`, title: `Milestone ${id}` });
  }
  const canonical = [
    "vision",
    "principles",
    "experience/game-design",
    "world/model",
    "architecture",
    "art-direction",
    "roadmap",
  ];
  for (const page of canonical) {
    const handbook = workspace.handbookPages.get(page);
    if (handbook) refs.push({ ref: page, title: handbook.title });
  }
  for (const id of [...workspace.requirementIds].sort()) {
    refs.push({ ref: id, title: id });
  }
  return refs;
}

function issuesCiting(workspace: Workspace, ref: string): IssueRecord[] {
  return [...workspace.issues.values()]
    .map((record) => record.data as unknown as IssueRecord)
    .filter((issue) => issue.requirements.includes(ref));
}

function evidenceCiting(workspace: Workspace, ref: string) {
  return [...workspace.evidence.values()].filter((item) =>
    Array.isArray(item.data.requirements)
      ? (item.data.requirements as string[]).includes(ref)
      : false,
  );
}

export function findGaps(
  input: { kind?: GapKind } = {},
  options: LibraryOptions = {},
): Result<{ kind: string; items: Array<Record<string, unknown>>; count: number }> {
  const workspace = workspaceOf(options);
  const kind = input.kind ?? "uncovered-requirements";
  if (!GAP_KINDS.includes(kind)) {
    return err("validation_failed", `Unknown gap kind ${kind}`);
  }
  const items: Array<Record<string, unknown>> = [];

  switch (kind) {
    case "uncovered-requirements": {
      for (const requirement of acceptedRequirementCatalog(workspace)) {
        const issues = issuesCiting(workspace, requirement.ref);
        const evidence = evidenceCiting(workspace, requirement.ref);
        if (issues.length === 0 && evidence.length === 0) {
          items.push({
            ref: requirement.ref,
            title: requirement.title,
            reason: "Accepted requirement has no issue and no evidence",
          });
        }
      }
      const trackSIssues = ["SIM-0004", "SIM-0005", "SIM-0006", "SIM-0007"];
      const trackSEvidence = [...workspace.evidence.values()].filter((item) =>
        trackSIssues.includes(String(item.data.issue)),
      );
      const cratesExist = existsSync(join(workspace.repoRoot, "crates"));
      if (!cratesExist || trackSEvidence.length === 0) {
        items.push({
          ref: "roadmap:M1",
          title: "M1 Track S",
          reason:
            "M1 Track S has issues SIM-0004 through SIM-0007, but crates/ is absent and no headless evidence is attached",
          issues: trackSIssues,
        });
      }
      break;
    }
    case "issues-without-context": {
      for (const record of workspace.issues.values()) {
        const issue = record.data as unknown as IssueRecord;
        if (issue.requirements.length === 0 && issue.type !== "documentation") {
          items.push({
            id: issue.id,
            reason: "Issue has no requirement references",
          });
        }
      }
      break;
    }
    case "insufficient-evidence": {
      for (const record of workspace.issues.values()) {
        const issue = record.data as unknown as IssueRecord;
        if (issue.status !== "review" && issue.status !== "done") continue;
        const related = relatedIds(workspace, issue.id);
        if (related.evidence.length === 0) {
          items.push({ id: issue.id, reason: "Issue claims completion without evidence" });
        }
      }
      break;
    }
    case "blocked-by-decision": {
      for (const record of workspace.issues.values()) {
        const issue = record.data as unknown as IssueRecord;
        const blockers = deriveBlockers(workspace, issue).filter(
          (blocker) => blocker.kind === "proposal" || blocker.kind === "question",
        );
        if (blockers.length > 0) {
          items.push({ id: issue.id, reason: blockers.map((item) => item.reason).join("; ") });
        }
      }
      break;
    }
    case "scope-leaks": {
      const valley = asProject(workspace, "PROJ-the-valley");
      for (const ref of valley?.requirements ?? []) {
        if (/^P-\d{3}$/.test(ref) && !workspace.adoptedProposals.has(ref)) {
          items.push({ ref, reason: "Unadopted proposal appears in Valley requirements" });
        }
      }
      break;
    }
    case "stale-verification": {
      for (const record of workspace.issues.values()) {
        const issue = record.data as unknown as IssueRecord;
        if (issue.status !== "done") continue;
        const review = latestReview(workspace, issue.id);
        if (!review) {
          items.push({ id: issue.id, reason: "Done issue has no review" });
        }
      }
      break;
    }
    default:
      return assertNever(kind, "Unknown gap kind");
  }

  return ok({ kind, items, count: items.length });
}

export function coverageView(options: LibraryOptions = {}): Result<Record<string, unknown>> {
  const workspace = workspaceOf(options);
  const requirements = acceptedRequirementCatalog(workspace).map((requirement) => {
    const issues = issuesCiting(workspace, requirement.ref).map((issue) => ({
      id: issue.id,
      title: issue.title,
      status: issue.status,
    }));
    const evidence = evidenceCiting(workspace, requirement.ref).map((item) => ({
      id: item.data.id,
      title: item.data.title,
      issue: item.data.issue,
    }));
    return { ...requirement, issues, evidence };
  });
  const gaps = findGaps({ kind: "uncovered-requirements" }, options);
  return ok({
    requirements,
    gaps: gaps.ok ? gaps.data.items : [],
  });
}

export function directorInbox(options: LibraryOptions = {}): Result<{ items: Array<Record<string, unknown>> }> {
  const workspace = workspaceOf(options);
  const items: Array<Record<string, unknown>> = [];

  const openIssues = [...workspace.issues.values()]
    .map((record) => record.data as unknown as IssueRecord)
    .filter((issue) => issue.status !== "done" && issue.status !== "cancelled");
  const blockingProposals = new Set<string>();
  for (const issue of openIssues) {
    for (const ref of issue.requiresAccepted ?? []) {
      if (/^P-\d{3}$/.test(ref) && !workspace.adoptedProposals.has(ref)) {
        blockingProposals.add(ref);
      }
    }
  }
  if (!workspace.adoptedProposals.has("P-007")) blockingProposals.add("P-007");

  const laterHorizon: string[] = [];
  for (const proposal of [...workspace.proposals].sort()) {
    if (workspace.adoptedProposals.has(proposal)) continue;
    if (blockingProposals.has(proposal)) {
      items.push({
        kind: "proposal",
        id: proposal,
        reason: `${proposal} awaits director approval`,
        href: "/decisions/proposals/",
      });
    } else {
      laterHorizon.push(proposal);
    }
  }
  if (laterHorizon.length > 0) {
    items.push({
      kind: "proposal-register",
      id: "later-horizon-proposals",
      reason: `${laterHorizon.length} later-horizon proposals remain unadopted`,
      href: "/decisions/proposals/",
      proposals: laterHorizon,
    });
  }

  for (const record of workspace.issues.values()) {
    const issue = record.data as unknown as IssueRecord;
    if (issue.verification === "director" && (issue.status === "ready" || issue.status === "review")) {
      items.push({
        kind: "director-verification",
        id: issue.id,
        title: issue.title,
        reason: `${issue.id} needs director judgment`,
      });
    }
    const review = latestReview(workspace, issue.id);
    if (issue.status === "review" && review?.data.verdict === "needs-director") {
      items.push({
        kind: "needs-director",
        id: issue.id,
        title: issue.title,
        reason: `Latest review of ${issue.id} requested director judgment`,
      });
    }
    for (const blocker of deriveBlockers(workspace, issue)) {
      if (blocker.kind === "proposal" || blocker.kind === "note") {
        items.push({
          kind: "blocker",
          id: issue.id,
          title: issue.title,
          reason: blocker.reason,
        });
      }
    }
  }

  for (const note of workspace.notes.values()) {
    if (note.data.kind === "scope-proposal") {
      items.push({
        kind: "scope-proposal",
        id: note.data.id,
        reason: String(note.data.title),
      });
    }
  }

  const unique = new Map<string, Record<string, unknown>>();
  for (const item of items) {
    unique.set(`${item.kind}:${item.id}`, item);
  }
  return ok({ items: [...unique.values()] });
}

export function inspectIssueView(id: string, options: LibraryOptions = {}) {
  const workspace = workspaceOf(options);
  const issue = getIssue({ id }, options);
  if (!issue.ok) return issue;
  const related = relatedIds(workspace, id);
  return ok({
    issue: issue.data,
    notes: related.notes.map((noteId) => workspace.notes.get(noteId)),
    evidence: related.evidence.map((evidenceId) => workspace.evidence.get(evidenceId)),
    reviews: related.reviews.map((reviewId) => workspace.reviews.get(reviewId)),
  });
}

const OPERATIONS = {
  list_projects: listProjects,
  get_project: getProject,
  list_issues: listIssues,
  get_issue: getIssue,
  get_ready_work: getReadyWork,
  get_dependencies: getDependencies,
  get_context: getContext,
  list_contributors: listContributors,
  create_project: createProject,
  create_issue: createIssue,
  update_issue: updateIssue,
  update_project: updateProject,
  promote_issue: promoteIssue,
  claim_issue: claimIssue,
  release_issue: releaseIssue,
  add_note: addNote,
  add_evidence: addEvidence,
  submit_for_review: submitForReview,
  record_review: recordReview,
  cancel_issue: cancelIssue,
  reopen_issue: reopenIssue,
  complete_project: completeProject,
  validate_workspace: validateWorkspaceOp,
  find_gaps: findGaps,
  director_inbox: directorInbox,
  coverage_view: coverageView,
} as const;

export type OperationName = keyof typeof OPERATIONS;

export function isOperation(name: string): name is OperationName {
  return name in OPERATIONS;
}

export function invoke(
  operation: string,
  input: unknown = {},
  options: LibraryOptions = {},
): Result<unknown> {
  if (!isOperation(operation)) {
    return err("validation_failed", `Unknown operation ${operation}`);
  }
  const payload = isRecord(input) ? input : {};
  const fn = OPERATIONS[operation] as (
    input: Record<string, unknown>,
    options: LibraryOptions,
  ) => Result<unknown>;
  return fn(payload, options);
}

export { loadWorkspace, validateWorkspace };
