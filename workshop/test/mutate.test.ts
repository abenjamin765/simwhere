import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  addEvidence,
  addNote,
  claimIssue,
  createIssue,
  recordReview,
  submitForReview,
  updateIssue,
} from "../src/library.ts";
import { copyRepoFixture } from "./helpers.ts";

function readySample(root: string) {
  const created = createIssue(
    {
      actorId: "who-director",
      title: "Sample slice issue",
      project: "PROJ-workshop",
      status: "ready",
      priority: "normal",
      type: "documentation",
      requirements: ["workshop/storage"],
      capabilities: ["workshop"],
      paths: ["workshop"],
      verification: "validation",
      body: `## Objective

Demonstrate the first slice.

## Context

Test fixture.

## Scope

Claim, note, evidence, submit.

## Out of scope

Game code.

## Invariants

Notes stay append-only.

## Acceptance criteria

- The slice can be submitted.

## Required evidence

A CLI transcript.
`,
    },
    { repoRoot: root },
  );
  assert.equal(created.ok, true, JSON.stringify(created));
  return created.ok ? String(created.data.id) : "";
}

describe("shared mutations", () => {
  it("rejects a stale revision claim", () => {
    const root = copyRepoFixture();
    const id = readySample(root);
    const first = claimIssue(
      { id, contributorId: "who-director", expectedRevision: 1 },
      { repoRoot: root },
    );
    assert.equal(first.ok, true, JSON.stringify(first));
    const stale = claimIssue(
      { id, contributorId: "who-reviewer", expectedRevision: 1 },
      { repoRoot: root },
    );
    assert.equal(stale.ok, false);
    if (!stale.ok) assert.equal(stale.error.code, "revision_conflict");
  });

  it("increments revision and sets claimedBy on a successful claim", () => {
    const root = copyRepoFixture();
    const id = readySample(root);
    const claimed = claimIssue(
      { id, contributorId: "who-director", expectedRevision: 1 },
      { repoRoot: root },
    );
    assert.equal(claimed.ok, true, JSON.stringify(claimed));
    if (claimed.ok) {
      assert.equal(claimed.data.status, "in_progress");
      assert.equal(claimed.data.revision, 2);
      assert.equal(claimed.data.claimedBy, "who-director");
    }
  });

  it("rejects an illegal transition", () => {
    const root = copyRepoFixture();
    const created = createIssue(
      {
        actorId: "who-director",
        title: "Still backlog",
        project: "PROJ-workshop",
        status: "backlog",
        requirements: ["workshop/storage"],
        capabilities: ["workshop"],
        verification: "validation",
      },
      { repoRoot: root },
    );
    assert.equal(created.ok, true);
    const id = created.ok ? String(created.data.id) : "";
    const claimed = claimIssue(
      { id, contributorId: "who-director", expectedRevision: 1 },
      { repoRoot: root },
    );
    assert.equal(claimed.ok, false);
    if (!claimed.ok) assert.equal(claimed.error.code, "illegal_transition");
  });

  it("appends notes and evidence as new files", () => {
    const root = copyRepoFixture();
    const id = readySample(root);
    claimIssue({ id, contributorId: "who-director", expectedRevision: 1 }, { repoRoot: root });
    const note = addNote(
      {
        kind: "progress",
        author: "who-director",
        relatesTo: [id],
        body: "Started the sample slice.",
        title: "Sample progress",
      },
      { repoRoot: root },
    );
    assert.equal(note.ok, true, JSON.stringify(note));
    const evidence = addEvidence(
      {
        kind: "docs-validation",
        issue: id,
        requirements: ["workshop/storage"],
        artifactRefs: ["AGENTS.md"],
        method: "Inspected the repository root AGENTS.md.",
        performer: "who-director",
        observed: "AGENTS.md is present.",
        limitations: "This is fixture evidence.",
      },
      { repoRoot: root },
    );
    assert.equal(evidence.ok, true, JSON.stringify(evidence));
    if (note.ok) {
      assert.equal(
        existsSync(join(root, "simwhere-docs/handbook/workshop/notes", `${note.data.id}.mdx`)),
        true,
      );
    }
    if (evidence.ok) {
      assert.equal(
        existsSync(join(root, "simwhere-docs/handbook/workshop/evidence", `${evidence.data.id}.mdx`)),
        true,
      );
    }
    const original = readFileSync(
      join(root, "simwhere-docs/handbook/workshop/notes/NOTE-0001.mdx"),
      "utf8",
    );
    assert.match(original, /Workshop foundations drafted/);
  });

  it("returns request-changes to an actionable state and accepts only with sufficient authority", () => {
    const root = copyRepoFixture();
    const id = readySample(root);
    claimIssue({ id, contributorId: "who-director", expectedRevision: 1 }, { repoRoot: root });
    addEvidence(
      {
        kind: "docs-validation",
        issue: id,
        artifactRefs: ["AGENTS.md"],
        method: "Read AGENTS.md",
        performer: "who-director",
        observed: "Present",
        limitations: "Fixture",
      },
      { repoRoot: root },
    );
    const submitted = submitForReview(
      { id, contributorId: "who-director", expectedRevision: 2 },
      { repoRoot: root },
    );
    assert.equal(submitted.ok, true, JSON.stringify(submitted));
    const returned = recordReview(
      {
        issue: id,
        reviewer: "who-reviewer",
        verdict: "request-changes",
        findings: "Need a clearer limitation statement.",
        evidenceConsidered: ["EV-0003"],
        expectedRevision: 3,
        submissionRevision: 3,
      },
      { repoRoot: root },
    );
    assert.equal(returned.ok, true, JSON.stringify(returned));
    if (returned.ok) assert.equal(returned.data.status, "in_progress");

    const directorIssue = createIssue(
      {
        actorId: "who-director",
        title: "Director-only sample",
        project: "PROJ-workshop",
        status: "ready",
        type: "review",
        requirements: ["workshop/workflow"],
        capabilities: ["review"],
        verification: "director",
        body: `## Objective\n\nDirector sample.\n\n## Context\n\nx\n\n## Scope\n\nx\n\n## Out of scope\n\nx\n\n## Invariants\n\nx\n\n## Acceptance criteria\n\nx\n\n## Required evidence\n\nx\n`,
      },
      { repoRoot: root },
    );
    const directorId = directorIssue.ok ? String(directorIssue.data.id) : "";
    claimIssue(
      { id: directorId, contributorId: "who-director", expectedRevision: 1 },
      { repoRoot: root },
    );
    addEvidence(
      {
        kind: "human-review",
        issue: directorId,
        artifactRefs: ["AGENTS.md"],
        method: "Read AGENTS.md",
        performer: "who-director",
        observed: "Present",
        limitations: "Fixture",
      },
      { repoRoot: root },
    );
    submitForReview(
      { id: directorId, contributorId: "who-director", expectedRevision: 2 },
      { repoRoot: root },
    );
    const advisory = recordReview(
      {
        issue: directorId,
        reviewer: "who-reviewer",
        verdict: "accept",
        findings: "Advisory cannot accept director verification.",
        evidenceConsidered: [],
        expectedRevision: 3,
        submissionRevision: 3,
      },
      { repoRoot: root },
    );
    assert.equal(advisory.ok, false);
    if (!advisory.ok) assert.equal(advisory.error.code, "unauthorized");
  });

  it("does not let update_issue mark work done", () => {
    const root = copyRepoFixture();
    const id = readySample(root);
    const updated = updateIssue(
      { id, actorId: "who-director", expectedRevision: 1, patch: { status: "done" } },
      { repoRoot: root },
    );
    assert.equal(updated.ok, false);
    if (!updated.ok) assert.equal(updated.error.code, "illegal_transition");
  });
});
