import { basename } from "node:path";
import { allRecords } from "./load.ts";
import { detectCycle, resolveRef } from "./refs.ts";
import { loadSchemas, validateAgainstSchema } from "./schema.ts";
import type {
  IssueRecord,
  LoadedRecord,
  RecordKind,
  ValidationIssue,
  Workspace,
} from "./types.ts";
import { ISSUE_STATUSES } from "./types.ts";

const REQUIRED_ISSUE_SECTIONS = [
  "## Objective",
  "## Context",
  "## Scope",
  "## Out of scope",
  "## Invariants",
  "## Acceptance criteria",
  "## Required evidence",
];

function asIssue(record: LoadedRecord): IssueRecord {
  return record.data as unknown as IssueRecord;
}

function filenameMatchesId(record: LoadedRecord): boolean {
  return basename(record.path) === `${String(record.data.id)}.mdx`;
}

function checkRefs(
  workspace: Workspace,
  refs: unknown,
  owner: string,
  errors: ValidationIssue[],
): void {
  if (!Array.isArray(refs)) return;
  for (const ref of refs) {
    if (typeof ref !== "string") continue;
    const resolved = resolveRef(workspace, ref);
    if (!resolved.ok) {
      errors.push({
        code: "reference_unresolved",
        message: `${owner} cites unresolved reference ${ref}`,
        details: { owner, ref },
      });
    }
  }
}

export function validateWorkspace(workspace: Workspace): {
  ok: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
} {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const schemas = loadSchemas(workspace.schemaRoot);
  for (const duplicate of workspace.duplicateIds) {
    errors.push({
      code: "validation_failed",
      message: `Duplicate ID ${duplicate.id}`,
      details: duplicate,
    });
  }

  for (const record of allRecords(workspace)) {
    const id = String(record.data.id ?? "");
    if (!id) {
      errors.push({
        code: "validation_failed",
        message: `${record.path} has no id`,
      });
      continue;
    }
    if (!filenameMatchesId(record)) {
      errors.push({
        code: "validation_failed",
        message: `${record.path} filename must match ID ${id}`,
      });
    }
    const schemaErrors = validateAgainstSchema(
      record.kind,
      record.data,
      schemas[record.kind],
    );
    for (const message of schemaErrors) {
      errors.push({
        code: "validation_failed",
        message: `${id}: ${message}`,
        details: { id },
      });
    }
  }

  for (const record of workspace.projects.values()) {
    const id = String(record.data.id);
    if (!workspace.projects.has(id) && record.data.id) {
      // loaded by id already
    }
    checkRefs(workspace, record.data.requirements, id, errors);
    checkRefs(workspace, record.data.dependsOn, id, errors);
    checkRefs(workspace, record.data.parallelWith, id, errors);
    checkRefs(workspace, record.data.openDecisions, id, errors);
    const dependsOn = Array.isArray(record.data.dependsOn)
      ? (record.data.dependsOn as string[])
      : [];
    const parallelWith = Array.isArray(record.data.parallelWith)
      ? (record.data.parallelWith as string[])
      : [];
    for (const parallel of parallelWith) {
      if (!dependsOn.includes(parallel)) {
        errors.push({
          code: "validation_failed",
          message: `${id} parallelWith ${parallel} is not in dependsOn`,
        });
      }
    }
    const milestone = record.data.milestone;
    if (typeof milestone === "string" && !workspace.milestones.has(milestone)) {
      errors.push({
        code: "reference_unresolved",
        message: `${id} cites unknown milestone ${milestone}`,
      });
    }
  }

  const projectDeps = new Map<string, string[]>();
  for (const record of workspace.projects.values()) {
    projectDeps.set(
      String(record.data.id),
      Array.isArray(record.data.dependsOn)
        ? (record.data.dependsOn as string[])
        : [],
    );
  }
  const projectCycle = detectCycle(projectDeps);
  if (projectCycle) {
    errors.push({
      code: "cycle_detected",
      message: `Project dependency cycle: ${projectCycle.join(" → ")}`,
      details: { cycle: projectCycle },
    });
  }

  const issueDeps = new Map<string, string[]>();
  for (const record of workspace.issues.values()) {
    const issue = asIssue(record);
    issueDeps.set(issue.id, issue.dependsOn ?? []);
    if (!workspace.projects.has(issue.project)) {
      errors.push({
        code: "reference_unresolved",
        message: `${issue.id} belongs to missing project ${issue.project}`,
      });
    }
    checkRefs(workspace, issue.requirements, issue.id, errors);
    checkRefs(workspace, issue.dependsOn, issue.id, errors);
    checkRefs(workspace, issue.resolves, issue.id, errors);
    checkRefs(workspace, issue.requiresAccepted, issue.id, errors);
    if (issue.status === "done") {
      for (const ref of issue.requiresAccepted ?? []) {
        if (/^P-\d{3}$/.test(ref) && !workspace.adoptedProposals.has(ref)) {
          errors.push({
            code: "validation_failed",
            message: `${issue.id} is done while ${ref} is unaccepted`,
          });
        }
      }
    }
    for (const capability of issue.capabilities ?? []) {
      if (!workspace.capabilities.has(capability)) {
        errors.push({
          code: "validation_failed",
          message: `${issue.id} uses unknown capability ${capability}`,
        });
      }
    }
    if (issue.assignee && !resolveRef(workspace, issue.assignee).ok) {
      errors.push({
        code: "reference_unresolved",
        message: `${issue.id} assignee ${issue.assignee} does not exist`,
      });
    }
    if (issue.claimedBy && !resolveRef(workspace, issue.claimedBy).ok) {
      errors.push({
        code: "reference_unresolved",
        message: `${issue.id} claimedBy ${issue.claimedBy} does not exist`,
      });
    }

    const claimed = issue.claimedBy !== null;
    const claimState = issue.status === "in_progress" || issue.status === "review";
    if (claimed !== claimState) {
      errors.push({
        code: "validation_failed",
        message: `${issue.id} violates W3: claimedBy is set iff status is in_progress or review`,
      });
    }
    if (issue.status === "ready" || issue.status === "in_progress" || issue.status === "review") {
      for (const section of REQUIRED_ISSUE_SECTIONS) {
        if (!record.body.includes(section)) {
          errors.push({
            code: "validation_failed",
            message: `${issue.id} is ${issue.status} but missing ${section}`,
          });
        }
      }
    }
    if (issue.status === "done") {
      const accepting = [...workspace.reviews.values()].some((review) => {
        return (
          review.data.issue === issue.id &&
          review.data.verdict === "accept" &&
          review.data.submissionRevisionUnknown !== true &&
          review.data.submissionRevision === issue.revision - 1
        );
      });
      if (!accepting) {
        errors.push({
          code: "validation_failed",
          message: `${issue.id} is done without an accepting review of the current submission (W2)`,
        });
      }
    }
    if (!ISSUE_STATUSES.includes(issue.status)) {
      errors.push({
        code: "validation_failed",
        message: `${issue.id} has unknown status ${issue.status}`,
      });
    }
  }

  const issueCycle = detectCycle(issueDeps);
  if (issueCycle) {
    errors.push({
      code: "cycle_detected",
      message: `Issue dependency cycle: ${issueCycle.join(" → ")}`,
      details: { cycle: issueCycle },
    });
  }

  for (const record of workspace.contributors.values()) {
    const id = String(record.data.id);
    const caps = Array.isArray(record.data.capabilities)
      ? (record.data.capabilities as string[])
      : [];
    for (const capability of caps) {
      if (!workspace.capabilities.has(capability)) {
        errors.push({
          code: "validation_failed",
          message: `${id} uses unknown capability ${capability}`,
        });
      }
    }
  }

  for (const record of workspace.notes.values()) {
    const id = String(record.data.id);
    checkRefs(workspace, record.data.relatesTo, id, errors);
    if (record.data.kind === "blocker-resolution") {
      const target = String(record.data.resolves ?? "");
      const original = workspace.notes.get(target);
      if (!original || original.data.kind !== "blocker") {
        errors.push({
          code: "reference_unresolved",
          message: `${id} resolves missing or non-blocker note ${target}`,
        });
      }
    }
    const author = String(record.data.author ?? "");
    if (author && !resolveRef(workspace, author).ok) {
      warnings.push({
        code: "warning",
        message: `${id} author ${author} is not a registered contributor`,
      });
    }
  }

  for (const record of workspace.evidence.values()) {
    const id = String(record.data.id);
    const issue = String(record.data.issue ?? "");
    if (!workspace.issues.has(issue)) {
      errors.push({
        code: "reference_unresolved",
        message: `${id} cites missing issue ${issue}`,
      });
    }
    checkRefs(workspace, record.data.requirements, id, errors);
    const artifacts = Array.isArray(record.data.artifactRefs)
      ? (record.data.artifactRefs as string[])
      : [];
    const method = String(record.data.method ?? "");
    if (artifacts.length === 0 && method.trim() === "") {
      errors.push({
        code: "validation_failed",
        message: `${id} has empty evidence (W8)`,
      });
    }
    for (const artifact of artifacts) {
      if (!resolveRef(workspace, artifact).ok) {
        errors.push({
          code: "reference_unresolved",
          message: `${id} cites missing artifact ${artifact}`,
        });
      }
    }
  }

  for (const record of workspace.reviews.values()) {
    const id = String(record.data.id);
    const issue = String(record.data.issue ?? "");
    if (!workspace.issues.has(issue)) {
      errors.push({
        code: "reference_unresolved",
        message: `${id} cites missing issue ${issue}`,
      });
    }
    checkRefs(workspace, record.data.evidenceConsidered, id, errors);
    const reviewer = String(record.data.reviewer ?? "");
    if (reviewer && !resolveRef(workspace, reviewer).ok) {
      errors.push({
        code: "reference_unresolved",
        message: `${id} reviewer ${reviewer} does not exist`,
      });
    }
  }

  for (const record of workspace.projects.values()) {
    if (record.data.id === "PROJ-the-valley") {
      const requirements = Array.isArray(record.data.requirements)
        ? (record.data.requirements as string[])
        : [];
      for (const ref of requirements) {
        if (/^P-\d{3}$/.test(ref) && !workspace.adoptedProposals.has(ref)) {
          errors.push({
            code: "validation_failed",
            message: `PROJ-the-valley cites unadopted proposal ${ref} (W7)`,
          });
        }
      }
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}

export function validateRecord(
  workspace: Workspace,
  kind: RecordKind,
  data: Record<string, unknown>,
): string[] {
  const schemas = loadSchemas(workspace.schemaRoot);
  return validateAgainstSchema(kind, data, schemas[kind]);
}
