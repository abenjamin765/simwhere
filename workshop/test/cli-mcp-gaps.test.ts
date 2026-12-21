import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, it } from "node:test";
import { findGaps, directorInbox } from "../src/library.ts";
import { findRepoRoot } from "../src/paths.ts";
import { copyRepoFixture } from "./helpers.ts";
import { claimIssue, createIssue } from "../src/library.ts";

const repo = findRepoRoot();
const cli = join(repo, "workshop/src/cli.ts");

function runCli(args: string[], cwd = repo) {
  return spawnSync("node", [cli, ...args], { cwd, encoding: "utf8" });
}

describe("CLI", () => {
  it("returns structured validation output", () => {
    const result = runCli(["validate_workspace"]);
    assert.equal(result.status, 0, result.stderr + result.stdout);
    const parsed = JSON.parse(result.stdout) as { ok: boolean; data: { ok: boolean } };
    assert.equal(parsed.ok, true);
    assert.equal(parsed.data.ok, true);
  });

  it("returns the documented error envelope", () => {
    const result = runCli(["get_issue", "--id", "SIM-9999"]);
    assert.equal(result.status, 1);
    const parsed = JSON.parse(result.stdout) as { ok: boolean; error: { code: string } };
    assert.equal(parsed.ok, false);
    assert.equal(parsed.error.code, "not_found");
  });
});

describe("MCP adapter", () => {
  it("returns revision_conflict or already_claimed on a second claim", () => {
    const root = copyRepoFixture();
    const created = createIssue(
      {
        actorId: "who-director",
        title: "MCP claim sample",
        project: "PROJ-workshop",
        status: "ready",
        type: "documentation",
        requirements: ["workshop/tools"],
        capabilities: ["workshop"],
        verification: "validation",
      },
      { repoRoot: root },
    );
    const id = created.ok ? String(created.data.id) : "";
    const first = claimIssue(
      { id, contributorId: "who-director", expectedRevision: 1 },
      { repoRoot: root },
    );
    assert.equal(first.ok, true);

    const mcp = join(repo, "workshop/src/mcp.ts");
    const payload = {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "claim_issue",
        arguments: { id, contributorId: "who-reviewer", expectedRevision: 1 },
      },
    };
    const body = JSON.stringify(payload);
    const framed = `Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`;
    const result = spawnSync("node", [mcp], {
      cwd: root,
      encoding: "utf8",
      input: framed,
    });
    assert.match(result.stdout, /revision_conflict|already_claimed/);
  });
});

describe("gaps and inbox", () => {
  it("lists the known M1 Track S gap", () => {
    const gaps = findGaps({ kind: "uncovered-requirements" }, { repoRoot: repo });
    assert.equal(gaps.ok, true);
    if (gaps.ok) {
      assert.equal(
        gaps.data.items.some((item) => String(item.title).includes("M1 Track S") || String(item.reason).includes("Track S")),
        true,
        JSON.stringify(gaps.data.items, null, 2),
      );
    }
  });

  it("puts SIM-0001 and SIM-0011 in the director inbox and ignores progress notes", () => {
    const inbox = directorInbox({ repoRoot: repo });
    assert.equal(inbox.ok, true);
    if (inbox.ok) {
      const ids = inbox.data.items.map((item) => item.id);
      assert.equal(ids.includes("SIM-0001"), true);
      assert.equal(ids.includes("SIM-0011"), true);
      assert.equal(ids.includes("NOTE-0002"), false);
      assert.equal(ids.includes("P-008"), false);
      assert.equal(ids.includes("later-horizon-proposals"), true);
    }
  });
});
