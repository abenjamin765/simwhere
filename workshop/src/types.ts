export const ISSUE_STATUSES = [
  "backlog",
  "ready",
  "in_progress",
  "review",
  "done",
  "cancelled",
] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];

export const PROJECT_STATUSES = [
  "proposed",
  "active",
  "paused",
  "complete",
  "cancelled",
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PRIORITIES = ["critical", "high", "normal", "low"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const ISSUE_TYPES = [
  "documentation",
  "research",
  "design",
  "engineering",
  "testing",
  "investigation",
  "review",
  "bugfix",
] as const;
export type IssueType = (typeof ISSUE_TYPES)[number];

export const VERIFICATION_LEVELS = [
  "validation",
  "automated",
  "independent",
  "director",
] as const;
export type Verification = (typeof VERIFICATION_LEVELS)[number];

export const NOTE_KINDS = [
  "progress",
  "finding",
  "question",
  "blocker",
  "blocker-resolution",
  "discussion",
  "observation",
  "handoff",
  "director-feedback",
  "scope-proposal",
] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

export const EVIDENCE_KINDS = [
  "test-result",
  "build-result",
  "screenshot",
  "performance",
  "playtest",
  "research-report",
  "implementation-ref",
  "docs-validation",
  "human-review",
  "agent-review",
] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export const REVIEW_VERDICTS = [
  "accept",
  "request-changes",
  "reject",
  "needs-director",
] as const;
export type ReviewVerdict = (typeof REVIEW_VERDICTS)[number];

export const REVIEW_AUTHORITIES = ["none", "advisory", "director"] as const;
export type ReviewAuthority = (typeof REVIEW_AUTHORITIES)[number];

export const CONTRIBUTOR_KINDS = ["human", "agent-role", "agent-session"] as const;
export type ContributorKind = (typeof CONTRIBUTOR_KINDS)[number];

export const CONTRIBUTOR_STATUSES = ["active", "unavailable", "retired"] as const;
export type ContributorStatus = (typeof CONTRIBUTOR_STATUSES)[number];

export const ERROR_CODES = [
  "not_found",
  "validation_failed",
  "illegal_transition",
  "revision_conflict",
  "blocked",
  "unauthorized",
  "already_claimed",
  "missing_evidence",
  "reference_unresolved",
  "cycle_detected",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export const GAP_KINDS = [
  "uncovered-requirements",
  "issues-without-context",
  "insufficient-evidence",
  "blocked-by-decision",
  "scope-leaks",
  "stale-verification",
] as const;
export type GapKind = (typeof GAP_KINDS)[number];

export const CONTEXT_DETAILS = ["brief", "standard", "full"] as const;
export type ContextDetail = (typeof CONTEXT_DETAILS)[number];

export type Json =
  | string
  | number
  | boolean
  | null
  | Json[]
  | { [key: string]: Json };

export type Frontmatter = Record<string, unknown>;

export type RecordKind =
  | "project"
  | "issue"
  | "contributor"
  | "note"
  | "evidence"
  | "review";

export interface LoadedRecord {
  kind: RecordKind;
  path: string;
  data: Frontmatter;
  body: string;
}

export interface ProjectRecord {
  id: string;
  title: string;
  description?: string;
  status: ProjectStatus;
  milestone: string | null;
  requirements: string[];
  dependsOn: string[];
  parallelWith: string[];
  openDecisions?: string[];
  created: string;
  updated: string;
}

export interface IssueRecord {
  id: string;
  title: string;
  description?: string;
  project: string;
  status: IssueStatus;
  priority: Priority;
  type: IssueType;
  assignee: string | null;
  claimedBy: string | null;
  claimedAt: string | null;
  claimRevision: number | null;
  revision: number;
  requirements: string[];
  resolves: string[];
  requiresAccepted: string[];
  dependsOn: string[];
  capabilities: string[];
  paths: string[];
  verification: Verification;
  created: string;
  updated: string;
}

export interface ContributorRecord {
  id: string;
  title: string;
  description?: string;
  kind: ContributorKind;
  status: ContributorStatus;
  capabilities: string[];
  limitations: string[];
  reviewAuthority: ReviewAuthority;
}

export interface NoteRecord {
  id: string;
  title: string;
  description?: string;
  kind: NoteKind;
  author: string;
  created: string;
  relatesTo: string[];
  authority: "note";
}

export interface EvidenceRecord {
  id: string;
  title: string;
  description?: string;
  kind: EvidenceKind;
  issue: string;
  requirements: string[];
  acceptanceCriteria?: string[];
  artifactRefs: string[];
  revision: string | null;
  method: string;
  performer: string;
  created: string;
}

export interface ReviewRecord {
  id: string;
  title: string;
  description?: string;
  issue: string;
  reviewer: string;
  created: string;
  verdict: ReviewVerdict;
  evidenceConsidered: string[];
}

export interface Workspace {
  repoRoot: string;
  docsRoot: string;
  handbookRoot: string;
  workshopRoot: string;
  schemaRoot: string;
  projects: Map<string, LoadedRecord>;
  issues: Map<string, LoadedRecord>;
  contributors: Map<string, LoadedRecord>;
  notes: Map<string, LoadedRecord>;
  evidence: Map<string, LoadedRecord>;
  reviews: Map<string, LoadedRecord>;
  duplicateIds: Array<{ id: string; first: string; second: string }>;
  handbookPages: Map<string, { path: string; title: string; headings: string[]; requirementIds: string[]; body: string }>;
  decisions: Set<string>;
  proposals: Set<string>;
  adoptedProposals: Set<string>;
  invariants: Set<string>;
  milestones: Set<string>;
  openDecisions: Set<string>;
  requirementIds: Set<string>;
  capabilities: Set<string>;
  authorizedProposals: Set<string>;
}

export interface ValidationIssue {
  code: ErrorCode | "warning";
  message: string;
  details?: Record<string, unknown>;
}

export interface OkResult<T> {
  ok: true;
  data: T;
  warnings: string[];
}

export interface ErrResult {
  ok: false;
  error: {
    code: ErrorCode;
    message: string;
    details?: Record<string, unknown>;
  };
}

export type Result<T> = OkResult<T> | ErrResult;

export function assertNever(value: never, message: string): never {
  throw new Error(`${message}: ${String(value)}`);
}
