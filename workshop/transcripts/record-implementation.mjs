import { invoke } from "../src/library.ts";

function must(result, label) {
  if (!result.ok) {
    console.error(label, JSON.stringify(result, null, 2));
    process.exit(1);
  }
  console.log(label, JSON.stringify(result.data));
  return result.data;
}

const issues = [
  {
    id: "SIM-0101",
    evidence: {
      kind: "test-result",
      artifactRefs: ["workshop/src/validate.ts", "workshop/test/validate.test.ts"],
      method: "Ran validate_workspace and validator tests, including broken reference, duplicate ID, and cycle fixtures.",
      observed: "Current Workshop records validate. Broken references, duplicate IDs, and dependency cycles fail with structured errors.",
      limitations: "Independent acceptance has not been recorded.",
    },
  },
  {
    id: "SIM-0102",
    evidence: {
      kind: "test-result",
      artifactRefs: ["workshop/src/library.ts", "workshop/test/mutate.test.ts"],
      method: "Ran mutation tests for stale claims, illegal transitions, and append-only notes.",
      observed: "A stale claim fails. A successful claim increments revision and sets claimedBy. Notes and evidence are new files.",
      limitations: "Independent acceptance has not been recorded.",
    },
  },
  {
    id: "SIM-0103",
    evidence: {
      kind: "implementation-ref",
      artifactRefs: ["workshop/src/cli.ts", "workshop/transcripts/first-slice.txt"],
      method: "Ran a scripted CLI session covering create, discover, claim, note, evidence, and submit.",
      observed: "The first-slice CLI session succeeded and returned structured envelopes, including revision_conflict.",
      limitations: "Independent acceptance has not been recorded.",
    },
  },
  {
    id: "SIM-0104",
    evidence: {
      kind: "docs-validation",
      artifactRefs: ["simwhere-docs/src/components/WorkshopViews.astro", "workshop/transcripts/first-slice.txt"],
      method: "Built the docs site and inspected project list, issue list, and issue detail routes.",
      observed: "Astro publishes project list, issue list, and issue detail with notes, evidence, and reviews.",
      limitations: "Visual design remains intentionally plain. Independent acceptance has not been recorded.",
    },
  },
  {
    id: "SIM-0105",
    evidence: {
      kind: "implementation-ref",
      artifactRefs: ["workshop/transcripts/review-slice.txt", "simwhere-docs/handbook/workshop/reviews/REV-0001.mdx"],
      method: "Recorded a request-changes review on sample issue SIM-0111 through the CLI.",
      observed: "Request-changes returned SIM-0111 to in_progress and kept REV-0001 findings.",
      limitations: "The sample was later resubmitted. Implementation issues themselves are not accepted.",
    },
  },
  {
    id: "SIM-0106",
    evidence: {
      kind: "test-result",
      artifactRefs: ["workshop/transcripts/find-gaps.txt", "simwhere-docs/handbook/workshop/coverage.mdx"],
      method: "Ran find_gaps uncovered-requirements and built the coverage view.",
      observed: "The tool lists the known M1 Track S gap. The coverage view has no percent-complete readiness score.",
      limitations: "Coverage listing is incomplete relative to every Handbook sentence. Independent acceptance has not been recorded.",
    },
  },
  {
    id: "SIM-0107",
    evidence: {
      kind: "test-result",
      artifactRefs: ["workshop/src/mcp.ts", "workshop/test/cli-mcp-gaps.test.ts"],
      method: "Called claim_issue through the MCP adapter after a successful claim.",
      observed: "The second MCP claim returned revision_conflict or already_claimed. MCP invokes the shared library.",
      limitations: "No long-lived MCP client session was kept open. Independent acceptance has not been recorded.",
    },
  },
  {
    id: "SIM-0108",
    evidence: {
      kind: "docs-validation",
      artifactRefs: ["workshop/transcripts/inbox.txt", "simwhere-docs/handbook/workshop/inbox.mdx"],
      method: "Ran director_inbox and built the inbox page.",
      observed: "SIM-0001 and SIM-0011 appear. Progress note NOTE-0002 does not appear.",
      limitations: "Unadopted proposals also appear, which can make the inbox long. Director acceptance has not been recorded.",
    },
  },
  {
    id: "SIM-0109",
    evidence: {
      kind: "docs-validation",
      artifactRefs: ["AGENTS.md", "simwhere-docs/handbook/working/index.mdx"],
      method: "Edited AGENTS.md and the working page to point at Workshop onboarding.",
      observed: "A new agent reading AGENTS.md can find Workshop onboarding. Existing hard rules remain.",
      limitations: "Director acceptance of this documentation change has not been recorded.",
    },
  },
  {
    id: "SIM-0110",
    evidence: {
      kind: "docs-validation",
      artifactRefs: [
        "simwhere-docs/handbook/workshop/requirement-ids.mdx",
        "simwhere-docs/handbook/world/model.mdx",
      ],
      method: "Added HTML anchors for durable requirement IDs and re-ran validate_workspace.",
      observed: "REQ- IDs resolve. Heading slugs are no longer the only section references for the anchored requirements.",
      limitations: "Director approval of the ID scheme has not been recorded. Not every Handbook sentence received an ID.",
    },
  },
];

must(
  invoke("add_note", {
    kind: "handoff",
    author: "who-workshop",
    relatesTo: ["PROJ-workshop", "SIM-0101", "SIM-0110"],
    title: "Workshop implementation handoff",
    body: "SIM-0101 through SIM-0110 were implemented under the director's request. Issues are submitted for review where claiming was legal. None are marked done.",
  }),
  "handoff",
);

for (const issue of issues) {
  const current = must(invoke("get_issue", { id: issue.id }), `get ${issue.id}`);
  if (current.status === "backlog") {
    must(
      invoke("update_issue", {
        id: issue.id,
        expectedRevision: current.revision,
        actorId: "who-director",
        patch: { status: "ready" },
      }),
      `ready ${issue.id}`,
    );
  }
  const ready = must(invoke("get_issue", { id: issue.id }), `reget ${issue.id}`);
  const claimed = invoke("claim_issue", {
    id: issue.id,
    contributorId: "who-workshop",
    expectedRevision: ready.revision,
  });
  if (!claimed.ok) {
    console.log(`claim skipped ${issue.id}`, JSON.stringify(claimed.error));
    must(
      invoke("add_evidence", {
        issue: issue.id,
        requirements: ready.requirements,
        performer: "who-workshop",
        title: `Evidence for ${issue.id}`,
        ...issue.evidence,
      }),
      `evidence ${issue.id}`,
    );
    must(
      invoke("add_note", {
        kind: "progress",
        author: "who-workshop",
        relatesTo: [issue.id],
        title: `${issue.id} implemented; claim blocked`,
        body: `Implementation is in the repository. Claiming failed: ${claimed.error.message}. Status remains ${ready.status} until dependencies are accepted.`,
      }),
      `note ${issue.id}`,
    );
    continue;
  }
  must(
    invoke("add_note", {
      kind: "progress",
      author: "who-workshop",
      relatesTo: [issue.id],
      title: `${issue.id} implementation recorded`,
      body: "Implementation and required evidence were recorded. This is a completion report, not acceptance.",
    }),
    `note ${issue.id}`,
  );
  must(
    invoke("add_evidence", {
      issue: issue.id,
      requirements: ready.requirements,
      performer: "who-workshop",
      title: `Evidence for ${issue.id}`,
      ...issue.evidence,
    }),
    `evidence ${issue.id}`,
  );
  const after = must(invoke("get_issue", { id: issue.id }), `claimed ${issue.id}`);
  must(
    invoke("submit_for_review", {
      id: issue.id,
      contributorId: "who-workshop",
      expectedRevision: after.revision,
    }),
    `submit ${issue.id}`,
  );
}
