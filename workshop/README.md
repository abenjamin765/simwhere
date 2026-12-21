# Workshop tools

Shared library, CLI, and MCP adapter for Simwhere Workshop.

CLI, MCP, and Astro server-side helpers all call `workshop/src/library.ts`. There is one validator and one mutation path.

## Commands

From the repository root:

```sh
node workshop/src/cli.ts validate_workspace
node workshop/src/cli.ts get_ready_work --contributorId who-simulation
node workshop/src/cli.ts claim_issue --id SIM-0004 --contributorId who-simulation --expectedRevision 1
npm test --prefix workshop
```

MCP stdio server:

```sh
node workshop/src/mcp.ts
```

No npm dependencies. Node 22+ is required for TypeScript execution.

## Coordination

Claims are atomic only inside this workspace. Revision checks detect stale writes. Git does not provide distributed mutual exclusion.
