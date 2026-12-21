import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { loadWorkspace } from "../src/load.ts";
import { validateWorkspace } from "../src/validate.ts";
import { findRepoRoot } from "../src/paths.ts";
import { copyRepoFixture } from "./helpers.ts";

describe("validate_workspace", () => {
  it("accepts the current representative Workshop records", () => {
    const result = validateWorkspace(loadWorkspace(findRepoRoot()));
    assert.equal(result.ok, true, JSON.stringify(result.errors, null, 2));
  });

  it("fails a broken reference", () => {
    const root = copyRepoFixture();
    writeFileSync(
      join(root, "simwhere-docs/handbook/workshop/issues/SIM-0004.mdx"),
      `---
id: SIM-0004
title: Scaffold crates/sim, sim-wasm, and sim-cli
description: broken ref fixture
project: PROJ-m1-hamlet
status: ready
priority: critical
type: engineering
assignee: null
claimedBy: null
claimedAt: null
claimRevision: null
revision: 1
requirements:
  - D-999
dependsOn: []
capabilities:
  - rust
paths:
  - crates/sim
verification: independent
created: 2026-12-20
updated: 2026-12-20
---

## Objective

x

## Context

x

## Scope

x

## Out of scope

x

## Invariants

x

## Acceptance criteria

x

## Required evidence

x
`,
    );
    const result = validateWorkspace(loadWorkspace(root));
    assert.equal(result.ok, false);
    assert.equal(
      result.errors.some((error) => error.code === "reference_unresolved"),
      true,
    );
  });

  it("fails a duplicate ID", () => {
    const root = copyRepoFixture();
    mkdirSync(join(root, "simwhere-docs/handbook/workshop/issues"), { recursive: true });
    writeFileSync(
      join(root, "simwhere-docs/handbook/workshop/issues/SIM-0999.mdx"),
      `---
id: SIM-0001
title: Duplicate
project: PROJ-m0-foundations
status: backlog
priority: low
type: documentation
assignee: null
claimedBy: null
claimedAt: null
claimRevision: null
revision: 1
requirements: []
dependsOn: []
capabilities: []
paths: []
verification: validation
created: 2026-12-20
updated: 2026-12-20
---

## Objective
x
`,
    );
    const result = validateWorkspace(loadWorkspace(root));
    assert.equal(result.ok, false);
    assert.equal(
      result.errors.some((error) => error.message.includes("Duplicate ID")),
      true,
    );
  });

  it("fails a dependency cycle", () => {
    const root = copyRepoFixture();
    const cycle = (id: string, dep: string) => `---
id: ${id}
title: Cycle ${id}
project: PROJ-workshop
status: backlog
priority: low
type: engineering
assignee: null
claimedBy: null
claimedAt: null
claimRevision: null
revision: 1
requirements:
  - workshop/storage
dependsOn:
  - ${dep}
capabilities:
  - workshop
paths:
  - workshop
verification: automated
created: 2026-12-20
updated: 2026-12-20
---

## Objective
x
`;
    writeFileSync(join(root, "simwhere-docs/handbook/workshop/issues/SIM-0888.mdx"), cycle("SIM-0888", "SIM-0889"));
    writeFileSync(join(root, "simwhere-docs/handbook/workshop/issues/SIM-0889.mdx"), cycle("SIM-0889", "SIM-0888"));
    const result = validateWorkspace(loadWorkspace(root));
    assert.equal(result.ok, false);
    assert.equal(
      result.errors.some((error) => error.code === "cycle_detected"),
      true,
    );
  });
});
