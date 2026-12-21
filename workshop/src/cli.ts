import { invoke } from "./library.ts";

function parseArgs(argv: string[]): { operation: string; input: Record<string, unknown> } {
  const [, , operation, ...rest] = argv;
  if (!operation || operation === "--help" || operation === "-h") {
    return { operation: "help", input: {} };
  }
  if (rest.length === 0) return { operation, input: {} };
  if (rest[0] === "--json") {
    return { operation, input: JSON.parse(rest.slice(1).join(" ") || "{}") as Record<string, unknown> };
  }
  if (rest[0].startsWith("{")) {
    return { operation, input: JSON.parse(rest.join(" ")) as Record<string, unknown> };
  }
  const input: Record<string, unknown> = {};
  for (let i = 0; i < rest.length; i += 1) {
    const token = rest[i];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    const value = rest[i + 1] && !rest[i + 1].startsWith("--") ? rest[++i] : "true";
    if (value === "true") input[key] = true;
    else if (value === "false") input[key] = false;
    else if (value === "null") input[key] = null;
    else if (/^-?\d+$/.test(value)) input[key] = Number(value);
    else if (value.startsWith("[") || value.startsWith("{")) input[key] = JSON.parse(value);
    else input[key] = value;
  }
  return { operation, input };
}

function printHelp(): void {
  process.stdout.write(`Workshop CLI

Usage:
  node workshop/src/cli.ts <operation> [--json '{...}']
  node workshop/src/cli.ts <operation> --id SIM-0004 --expectedRevision 1

Operations match the shared library: list_projects, get_project, list_issues,
get_issue, get_ready_work, get_dependencies, get_context, list_contributors,
create_project, create_issue, update_issue, update_project, promote_issue,
claim_issue, release_issue, add_note, add_evidence, submit_for_review,
record_review, cancel_issue, reopen_issue, complete_project,
validate_workspace, find_gaps, director_inbox, coverage_view.

Output is always the structured Workshop envelope.
`);
}

const { operation, input } = parseArgs(process.argv);
if (operation === "help") {
  printHelp();
  process.exit(0);
}

const result = invoke(operation, input);
process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
process.exit(result.ok ? 0 : 1);
