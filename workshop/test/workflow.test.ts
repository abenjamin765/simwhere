import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, it } from "node:test";
import { invoke } from "../src/library.ts";
import { findRepoRoot } from "../src/paths.ts";
import { copyRepoFixture } from "./helpers.ts";

const repo = findRepoRoot();
const cli = join(repo, "workshop/src/cli.ts");
const mcp = join(repo, "workshop/src/mcp.ts");

const BODY = `## Objective

Fixture workflow.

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

function runCli(root: string, operation: string, input: Record<string, unknown> = {}) {
  const result = spawnSync("node", [cli, operation, "--json", JSON.stringify(input)], {
    cwd: root,
    encoding: "utf8",
  });
  const parsed = JSON.parse(result.stdout) as {
    ok: boolean;
    data?: Record<string, unknown>;
    error?: { code: string; message: string };
  };
  return { result, parsed };
}

function runMcp(root: string, name: string, args: Record<string, unknown>) {
  const payload = {
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name, arguments: args },
  };
  const body = JSON.stringify(payload);
  const framed = `Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`;
  const result = spawnSync("node", [mcp], {
    cwd: root,
    encoding: "utf8",
    input: framed,
  });
  const match = result.stdout.match(/\{[\s\S]*\}$/);
  assert.ok(match, result.stdout + result.stderr);
  const rpc = JSON.parse(match[0]) as {
    result: { content: Array<{ text: string }>; isError: boolean };
  };
  return JSON.parse(rpc.result.content[0].text) as {
    ok: boolean;
    data?: Record<string, unknown>;
    error?: { code: string };
  };
}

describe("documented workflow", () => {
  it("runs the complete CLI sequence on disposable records", () => {
    const root = copyRepoFixture();
    const project = runCli(root, "create_project", {
      actorId: "who-director",
      id: "PROJ-e2e",
      title: "E2E fixture",
      requirements: ["workshop/storage"],
    });
    assert.equal(project.parsed.ok, true, JSON.stringify(project.parsed));

    const created = runCli(root, "create_issue", {
      actorId: "who-director",
      title: "E2E issue",
      project: "PROJ-e2e",
      status: "backlog",
      type: "documentation",
      requirements: ["workshop/storage"],
      capabilities: ["workshop"],
      verification: "independent",
      body: BODY,
    });
    assert.equal(created.parsed.ok, true, JSON.stringify(created.parsed));
    const id = String(created.parsed.data?.id);

    const promoted = runCli(root, "promote_issue", {
      id,
      actorId: "who-director",
      expectedRevision: 1,
    });
    assert.equal(promoted.parsed.ok, true, JSON.stringify(promoted.parsed));

    const ready = runCli(root, "get_ready_work", { contributorId: "who-workshop" });
    assert.equal(ready.parsed.ok, true);
    const readyIds = ((ready.parsed.data?.issues as Array<{ id: string }>) ?? []).map((issue) => issue.id);
    assert.equal(readyIds.includes(id), true);

    const claimed = runCli(root, "claim_issue", {
      id,
      contributorId: "who-workshop",
      expectedRevision: 2,
    });
    assert.equal(claimed.parsed.ok, true, JSON.stringify(claimed.parsed));

    const competing = runCli(root, "claim_issue", {
      id,
      contributorId: "who-visual",
      expectedRevision: 3,
    });
    assert.equal(competing.parsed.ok, false);
    assert.equal(
      ["already_claimed", "illegal_transition"].includes(String(competing.parsed.error?.code)),
      true,
    );

    const progress = runCli(root, "add_note", {
      kind: "progress",
      author: "who-workshop",
      relatesTo: [id],
      body: "Started the fixture.",
    });
    assert.equal(progress.parsed.ok, true, JSON.stringify(progress.parsed));

    const blocker = runCli(root, "add_note", {
      kind: "blocker",
      author: "who-workshop",
      relatesTo: [id],
      body: "Need a confirmed fixture path.",
    });
    assert.equal(blocker.parsed.ok, true, JSON.stringify(blocker.parsed));

    const blocked = runCli(root, "get_issue", { id });
    assert.equal(blocked.parsed.ok, true);
    assert.equal(blocked.parsed.data?.blocked, true);

    const resolved = runCli(root, "add_note", {
      kind: "blocker-resolution",
      author: "who-director",
      relatesTo: [id],
      resolves: blocker.parsed.data?.id,
      body: "The fixture path is confirmed.",
    });
    assert.equal(resolved.parsed.ok, true, JSON.stringify(resolved.parsed));

    const unblocked = runCli(root, "get_issue", { id });
    assert.equal(unblocked.parsed.data?.blocked, false);

    const evidence = runCli(root, "add_evidence", {
      kind: "docs-validation",
      issue: id,
      artifactRefs: ["AGENTS.md"],
      method: "Read AGENTS.md",
      performer: "who-workshop",
      observed: "Present",
      limitations: "Fixture",
    });
    assert.equal(evidence.parsed.ok, true, JSON.stringify(evidence.parsed));

    const submitted = runCli(root, "submit_for_review", {
      id,
      contributorId: "who-workshop",
      expectedRevision: 3,
    });
    assert.equal(submitted.parsed.ok, true, JSON.stringify(submitted.parsed));

    const changes = runCli(root, "record_review", {
      issue: id,
      reviewer: "who-reviewer",
      verdict: "request-changes",
      findings: "Need a clearer limitation.",
      evidenceConsidered: [evidence.parsed.data?.id],
      expectedRevision: 4,
      submissionRevision: 4,
    });
    assert.equal(changes.parsed.ok, true, JSON.stringify(changes.parsed));
    assert.equal(changes.parsed.data?.status, "in_progress");

    const resubmitted = runCli(root, "submit_for_review", {
      id,
      contributorId: "who-workshop",
      expectedRevision: 5,
    });
    assert.equal(resubmitted.parsed.ok, true, JSON.stringify(resubmitted.parsed));

    const accepted = runCli(root, "record_review", {
      issue: id,
      reviewer: "who-reviewer",
      verdict: "accept",
      findings: "Current submission accepted.",
      evidenceConsidered: [evidence.parsed.data?.id],
      expectedRevision: 6,
      submissionRevision: 6,
    });
    assert.equal(accepted.parsed.ok, true, JSON.stringify(accepted.parsed));
    assert.equal(accepted.parsed.data?.status, "done");

    const reopened = runCli(root, "reopen_issue", {
      id,
      directorId: "who-director",
      reason: "Need another pass.",
      expectedRevision: 7,
    });
    assert.equal(reopened.parsed.ok, true, JSON.stringify(reopened.parsed));

    const after = runCli(root, "get_issue", { id });
    assert.equal(after.parsed.data?.status, "ready");
    assert.equal(after.parsed.data?.currentAcceptance, false);
    const historical = runCli(root, "get_issue", { id });
    assert.equal(
      ((historical.parsed.data?.related as { reviews: string[] }).reviews ?? []).includes(
        String(accepted.parsed.data?.id),
      ),
      true,
    );
  });

  it("uses the same library behavior through MCP", () => {
    const root = copyRepoFixture();
    const created = invoke(
      "create_issue",
      {
        actorId: "who-director",
        title: "MCP workflow sample",
        project: "PROJ-workshop",
        status: "ready",
        type: "documentation",
        requirements: ["workshop/tools"],
        capabilities: ["workshop"],
        verification: "independent",
        body: BODY,
      },
      { repoRoot: root },
    );
    assert.equal(created.ok, true, JSON.stringify(created));
    const id = created.ok ? String(created.data.id) : "";
    const libraryClaim = invoke(
      "claim_issue",
      { id, contributorId: "who-workshop", expectedRevision: 1 },
      { repoRoot: root },
    );
    const mcpRoot = copyRepoFixture();
    const mcpCreated = runMcp(mcpRoot, "create_issue", {
      actorId: "who-director",
      title: "MCP workflow sample",
      project: "PROJ-workshop",
      status: "ready",
      type: "documentation",
      requirements: ["workshop/tools"],
      capabilities: ["workshop"],
      verification: "independent",
      body: BODY,
    });
    assert.equal(mcpCreated.ok, true, JSON.stringify(mcpCreated));
    const mcpId = String(mcpCreated.data?.id);
    const mcpClaim = runMcp(mcpRoot, "claim_issue", {
      id: mcpId,
      contributorId: "who-workshop",
      expectedRevision: 1,
    });
    assert.equal(libraryClaim.ok, true);
    assert.equal(mcpClaim.ok, true);
    if (libraryClaim.ok) {
      assert.equal(mcpClaim.data?.status, libraryClaim.data.status);
      assert.equal(mcpClaim.data?.revision, libraryClaim.data.revision);
    }
    const mcpReject = runMcp(mcpRoot, "record_review", {
      issue: mcpId,
      reviewer: "who-reviewer",
      verdict: "reject",
      findings: "Not in review yet",
      evidenceConsidered: [],
      expectedRevision: 2,
      submissionRevision: 2,
    });
    assert.equal(mcpReject.ok, false);
    assert.equal(mcpReject.error?.code, "illegal_transition");
  });
});
