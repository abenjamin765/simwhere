import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  addEvidence,
  addNote,
  cancelIssue,
  claimIssue,
  completeProject,
  createIssue,
  createProject,
  getIssue,
  getReadyWork,
  promoteIssue,
  recordReview,
  reopenIssue,
  submitForReview,
  updateIssue,
  updateProject,
} from "../src/library.ts";
import { loadWorkspace } from "../src/load.ts";
import { parseMdx } from "../src/mdx.ts";
import { copyRepoFixture } from "./helpers.ts";

const BODY = `## Objective

Fixture work.

## Context

Disposable test record.

## Scope

The named fixture only.

## Out of scope

Game code.

## Invariants

Handbook remains authoritative.

## Acceptance criteria

- The fixture can be submitted.

## Required evidence

A note of what was observed.
`;

function plannerIssue(root: string, extra: Record<string, unknown> = {}) {
  const created = createIssue(
    {
      actorId: "who-director",
      title: "Fixture issue",
      project: "PROJ-workshop",
      status: "backlog",
      type: "documentation",
      requirements: ["workshop/storage"],
      capabilities: ["workshop"],
      paths: ["workshop"],
      verification: "independent",
      body: BODY,
      ...extra,
    },
    { repoRoot: root },
  );
  assert.equal(created.ok, true, JSON.stringify(created));
  return created.ok ? String(created.data.id) : "";
}

describe("confirmed defects", () => {
  it("create_issue writes resolves and requiresAccepted", () => {
    const root = copyRepoFixture();
    const id = plannerIssue(root);
    const parsed = parseMdx(
      readFileSync(join(root, "simwhere-docs/handbook/workshop/issues", `${id}.mdx`), "utf8"),
    );
    assert.deepEqual(parsed.data.resolves, []);
    assert.deepEqual(parsed.data.requiresAccepted, []);
    assert.match(String(parsed.data.created), /^\d{4}-\d{2}-\d{2}$/);
  });

  it("add_note writes resolves for ordinary and blocker-resolution notes", () => {
    const root = copyRepoFixture();
    const id = plannerIssue(root);
    const promoted = promoteIssue(
      { id, actorId: "who-director", expectedRevision: 1 },
      { repoRoot: root },
    );
    assert.equal(promoted.ok, true, JSON.stringify(promoted));
    claimIssue({ id, contributorId: "who-workshop", expectedRevision: 2 }, { repoRoot: root });
    const progress = addNote(
      {
        kind: "progress",
        author: "who-workshop",
        relatesTo: [id],
        body: "Started.",
      },
      { repoRoot: root },
    );
    assert.equal(progress.ok, true, JSON.stringify(progress));
    const blocker = addNote(
      {
        kind: "blocker",
        author: "who-workshop",
        relatesTo: [id],
        body: "Need a fixture path.",
      },
      { repoRoot: root },
    );
    assert.equal(blocker.ok, true, JSON.stringify(blocker));
    const blocked = getIssue({ id }, { repoRoot: root });
    assert.equal(blocked.ok, true);
    if (blocked.ok) assert.equal(blocked.data.blocked, true);
    const resolution = addNote(
      {
        kind: "blocker-resolution",
        author: "who-workshop",
        relatesTo: [id],
        resolves: blocker.ok ? String(blocker.data.id) : "",
        body: "Path exists.",
      },
      { repoRoot: root },
    );
    assert.equal(resolution.ok, true, JSON.stringify(resolution));
    const cleared = getIssue({ id }, { repoRoot: root });
    if (cleared.ok) assert.equal(cleared.data.blocked, false);
    const ordinary = parseMdx(
      readFileSync(
        join(root, "simwhere-docs/handbook/workshop/notes", `${progress.ok ? progress.data.id : ""}.mdx`),
        "utf8",
      ),
    );
    assert.equal(ordinary.data.resolves, null);
  });

  it("add_evidence distinguishes known and unknown revisions", () => {
    const root = copyRepoFixture();
    const id = plannerIssue(root, { status: "ready" });
    const unknown = addEvidence(
      {
        kind: "docs-validation",
        issue: id,
        artifactRefs: ["AGENTS.md"],
        method: "Read AGENTS.md",
        performer: "who-workshop",
        observed: "Present",
        limitations: "Revision unknown",
      },
      { repoRoot: root },
    );
    assert.equal(unknown.ok, true, JSON.stringify(unknown));
    if (unknown.ok) {
      const parsed = parseMdx(
        readFileSync(
          join(root, "simwhere-docs/handbook/workshop/evidence", `${unknown.data.id}.mdx`),
          "utf8",
        ),
      );
      assert.equal(parsed.data.revision, null);
      assert.equal(parsed.data.revisionUnknown, true);
    }
    const known = addEvidence(
      {
        kind: "implementation-ref",
        issue: id,
        artifactRefs: ["AGENTS.md"],
        revision: "abc123",
        revisionUnknown: false,
        method: "Cited a known revision",
        performer: "who-workshop",
        observed: "Revision supplied by caller",
        limitations: "Fixture",
      },
      { repoRoot: root },
    );
    assert.equal(known.ok, true, JSON.stringify(known));
    if (known.ok) {
      const parsed = parseMdx(
        readFileSync(
          join(root, "simwhere-docs/handbook/workshop/evidence", `${known.data.id}.mdx`),
          "utf8",
        ),
      );
      assert.equal(parsed.data.revision, "abc123");
      assert.equal(parsed.data.revisionUnknown, false);
    }
  });

  it("record_review writes submission fields and reject does not cancel", () => {
    const root = copyRepoFixture();
    const id = plannerIssue(root, { status: "ready" });
    claimIssue({ id, contributorId: "who-workshop", expectedRevision: 1 }, { repoRoot: root });
    addEvidence(
      {
        kind: "docs-validation",
        issue: id,
        artifactRefs: ["AGENTS.md"],
        method: "Read AGENTS.md",
        performer: "who-workshop",
        observed: "Present",
        limitations: "Fixture",
      },
      { repoRoot: root },
    );
    const submitted = submitForReview(
      { id, contributorId: "who-workshop", expectedRevision: 2 },
      { repoRoot: root },
    );
    assert.equal(submitted.ok, true, JSON.stringify(submitted));
    const rejected = recordReview(
      {
        issue: id,
        reviewer: "who-reviewer",
        verdict: "reject",
        findings: "Submission is incomplete.",
        evidenceConsidered: [],
        expectedRevision: 3,
        submissionRevision: 3,
      },
      { repoRoot: root },
    );
    assert.equal(rejected.ok, true, JSON.stringify(rejected));
    if (rejected.ok) {
      assert.notEqual(rejected.data.status, "cancelled");
      const review = parseMdx(
        readFileSync(
          join(root, "simwhere-docs/handbook/workshop/reviews", `${rejected.data.id}.mdx`),
          "utf8",
        ),
      );
      assert.equal(review.data.submissionRevision, 3);
      assert.equal(review.data.submissionRevisionUnknown, false);
    }
  });

  it("update_issue rejects unauthorized and unidentified actors", () => {
    const root = copyRepoFixture();
    const id = plannerIssue(root, { status: "ready" });
    const unidentified = updateIssue(
      { id, expectedRevision: 1, patch: { priority: "low" } },
      { repoRoot: root },
    );
    assert.equal(unidentified.ok, false);
    if (!unidentified.ok) assert.equal(unidentified.error.code, "unauthorized");
    const contributor = updateIssue(
      {
        id,
        actorId: "who-workshop",
        expectedRevision: 1,
        patch: { assignee: "who-workshop", priority: "low", requirements: ["workshop/tools"] },
      },
      { repoRoot: root },
    );
    assert.equal(contributor.ok, false);
    if (!contributor.ok) assert.equal(contributor.error.code, "unauthorized");
  });

  it("exposes documented planning operations", () => {
    const root = copyRepoFixture();
    const project = createProject(
      {
        actorId: "who-director",
        id: "PROJ-fixture",
        title: "Fixture project",
        requirements: ["workshop/storage"],
      },
      { repoRoot: root },
    );
    assert.equal(project.ok, true, JSON.stringify(project));
    const updated = updateProject(
      {
        id: "PROJ-fixture",
        actorId: "who-director",
        patch: { description: "Updated fixture" },
      },
      { repoRoot: root },
    );
    assert.equal(updated.ok, true, JSON.stringify(updated));
    const id = plannerIssue(root, { project: "PROJ-fixture" });
    const promoted = promoteIssue(
      { id, actorId: "who-director", expectedRevision: 1 },
      { repoRoot: root },
    );
    assert.equal(promoted.ok, true, JSON.stringify(promoted));
    const cancelled = cancelIssue(
      { id, directorId: "who-director", reason: "Fixture cancel", expectedRevision: 2 },
      { repoRoot: root },
    );
    assert.equal(cancelled.ok, true, JSON.stringify(cancelled));
    const completed = completeProject(
      {
        id: "PROJ-fixture",
        directorId: "who-workshop",
        evidenceConsidered: ["EV-0001"],
        reason: "Not the director",
      },
      { repoRoot: root },
    );
    assert.equal(completed.ok, false);
    if (!completed.ok) assert.equal(completed.error.code, "unauthorized");
  });
});

describe("authorization model", () => {
  it("rejects unknown claimants, stale revisions, and competing claims", () => {
    const root = copyRepoFixture();
    const id = plannerIssue(root, { status: "ready" });
    const unknown = claimIssue(
      { id, contributorId: "who-nobody", expectedRevision: 1 },
      { repoRoot: root },
    );
    assert.equal(unknown.ok, false);
    const first = claimIssue(
      { id, contributorId: "who-workshop", expectedRevision: 1 },
      { repoRoot: root },
    );
    assert.equal(first.ok, true, JSON.stringify(first));
    const stale = claimIssue(
      { id, contributorId: "who-visual", expectedRevision: 1 },
      { repoRoot: root },
    );
    assert.equal(stale.ok, false);
    if (!stale.ok) assert.equal(stale.error.code, "revision_conflict");
    const competing = claimIssue(
      { id, contributorId: "who-visual", expectedRevision: 2 },
      { repoRoot: root },
    );
    assert.equal(competing.ok, false);
    if (!competing.ok) {
      assert.equal(["already_claimed", "illegal_transition"].includes(competing.error.code), true);
    }
  });

  it("blocks dependency and requiresAccepted claims, but not resolves-only proposals", () => {
    const root = copyRepoFixture();
    const blocked = plannerIssue(root, {
      status: "ready",
      dependsOn: ["SIM-0004"],
    });
    const depClaim = claimIssue(
      { id: blocked, contributorId: "who-workshop", expectedRevision: 1 },
      { repoRoot: root },
    );
    assert.equal(depClaim.ok, false);
    if (!depClaim.ok) assert.equal(depClaim.error.code, "blocked");

    const gated = plannerIssue(root, {
      status: "ready",
      requiresAccepted: ["P-007"],
    });
    const gatedClaim = claimIssue(
      { id: gated, contributorId: "who-workshop", expectedRevision: 1 },
      { repoRoot: root },
    );
    assert.equal(gatedClaim.ok, false);
    if (!gatedClaim.ok) assert.equal(gatedClaim.error.code, "blocked");

    const resolver = plannerIssue(root, {
      status: "ready",
      requirements: ["P-007"],
      resolves: ["P-007"],
    });
    const resolveClaim = claimIssue(
      { id: resolver, contributorId: "who-director", expectedRevision: 1 },
      { repoRoot: root },
    );
    assert.equal(resolveClaim.ok, true, JSON.stringify(resolveClaim));
  });

  it("prevents self-acceptance of independent work and director-only bypass", () => {
    const root = copyRepoFixture();
    const id = plannerIssue(root, { status: "ready", verification: "independent" });
    claimIssue({ id, contributorId: "who-workshop", expectedRevision: 1 }, { repoRoot: root });
    addEvidence(
      {
        kind: "docs-validation",
        issue: id,
        artifactRefs: ["AGENTS.md"],
        method: "Read AGENTS.md",
        performer: "who-workshop",
        observed: "Present",
        limitations: "Fixture",
      },
      { repoRoot: root },
    );
    submitForReview({ id, contributorId: "who-workshop", expectedRevision: 2 }, { repoRoot: root });
    const selfAccept = recordReview(
      {
        issue: id,
        reviewer: "who-workshop",
        verdict: "accept",
        findings: "Self accept",
        evidenceConsidered: [],
        expectedRevision: 3,
        submissionRevision: 3,
      },
      { repoRoot: root },
    );
    assert.equal(selfAccept.ok, false);
    if (!selfAccept.ok) assert.equal(selfAccept.error.code, "unauthorized");

    const cancel = cancelIssue(
      { id, directorId: "who-reviewer", reason: "Reviewer cancel", expectedRevision: 3 },
      { repoRoot: root },
    );
    assert.equal(cancel.ok, false);
    if (!cancel.ok) assert.equal(cancel.error.code, "unauthorized");
  });

  it("does not complete a project from closed issues alone, and reopen drops current acceptance", () => {
    const root = copyRepoFixture();
    const project = createProject(
      {
        actorId: "who-director",
        id: "PROJ-ready-check",
        title: "Readiness fixture",
        requirements: ["workshop/storage"],
      },
      { repoRoot: root },
    );
    assert.equal(project.ok, true, JSON.stringify(project));
    const id = plannerIssue(root, {
      project: "PROJ-ready-check",
      status: "ready",
      verification: "validation",
    });
    claimIssue({ id, contributorId: "who-workshop", expectedRevision: 1 }, { repoRoot: root });
    addEvidence(
      {
        kind: "docs-validation",
        issue: id,
        artifactRefs: ["AGENTS.md"],
        method: "Read AGENTS.md",
        performer: "who-workshop",
        observed: "Present",
        limitations: "Fixture",
      },
      { repoRoot: root },
    );
    submitForReview({ id, contributorId: "who-workshop", expectedRevision: 2 }, { repoRoot: root });
    const accepted = recordReview(
      {
        issue: id,
        reviewer: "who-reviewer",
        verdict: "accept",
        findings: "Fixture accepted",
        evidenceConsidered: [],
        expectedRevision: 3,
        submissionRevision: 3,
      },
      { repoRoot: root },
    );
    assert.equal(accepted.ok, true, JSON.stringify(accepted));
    const premature = completeProject(
      {
        id: "PROJ-ready-check",
        directorId: "who-director",
        evidenceConsidered: [],
        reason: "Issues closed",
      },
      { repoRoot: root },
    );
    assert.equal(premature.ok, false);
    const reopened = reopenIssue(
      { id, directorId: "who-director", reason: "Need another pass", expectedRevision: 4 },
      { repoRoot: root },
    );
    assert.equal(reopened.ok, true, JSON.stringify(reopened));
    const after = getIssue({ id }, { repoRoot: root });
    assert.equal(after.ok, true);
    if (after.ok) {
      assert.equal(after.data.status, "ready");
      assert.equal(after.data.currentAcceptance, false);
    }
    const historical = existsSync(
      join(root, "simwhere-docs/handbook/workshop/reviews", `${accepted.ok ? accepted.data.id : ""}.mdx`),
    );
    assert.equal(historical, true);
    const ready = getReadyWork({ contributorId: "who-workshop" }, { repoRoot: root });
    assert.equal(ready.ok, true);
  });
});

describe("atomic review recovery", () => {
  it("replays a pending review journal so the review and issue transition both land", () => {
    const root = copyRepoFixture();
    const reviewPath = join(root, "simwhere-docs/handbook/workshop/reviews/REV-0999.mdx");
    const issuePath = join(root, "simwhere-docs/handbook/workshop/issues/SIM-0001.mdx");
    const originalIssue = readFileSync(issuePath, "utf8");
    mkdirSync(join(root, "workshop/data"), { recursive: true });
    writeFileSync(
      join(root, "workshop/data/pending-writes.json"),
      `${JSON.stringify(
        {
          writes: [
            {
              path: reviewPath,
              contents: `---
id: REV-0999
title: Recovered review
issue: SIM-0001
reviewer: who-reviewer
created: "2026-12-20"
verdict: request-changes
evidenceConsidered: []
submissionRevision: 1
submissionRevisionUnknown: false
---

## Findings

Recovered from the journal.
`,
            },
            {
              path: issuePath,
              contents: originalIssue.replace("status: ready", "status: review"),
            },
          ],
        },
        null,
        2,
      )}\n`,
    );
    const workspace = loadWorkspace(root);
    assert.equal(workspace.reviews.has("REV-0999"), true);
    assert.equal(workspace.issues.get("SIM-0001")?.data.status, "review");
    assert.equal(existsSync(join(root, "workshop/data/pending-writes.json")), false);
  });
});

