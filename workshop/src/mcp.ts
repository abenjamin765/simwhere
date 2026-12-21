import { invoke, isOperation } from "./library.ts";

interface JsonRpc {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

const TOOLS = [
  "list_projects",
  "get_project",
  "list_issues",
  "get_issue",
  "get_ready_work",
  "get_dependencies",
  "get_context",
  "list_contributors",
  "create_project",
  "create_issue",
  "update_issue",
  "update_project",
  "promote_issue",
  "claim_issue",
  "release_issue",
  "add_note",
  "add_evidence",
  "submit_for_review",
  "record_review",
  "cancel_issue",
  "reopen_issue",
  "complete_project",
  "validate_workspace",
  "find_gaps",
  "director_inbox",
  "coverage_view",
];

function send(message: unknown): void {
  const body = JSON.stringify(message);
  process.stdout.write(`Content-Length: ${Buffer.byteLength(body, "utf8")}\r\n\r\n${body}`);
}

function result(id: JsonRpc["id"], value: unknown): void {
  send({ jsonrpc: "2.0", id, result: value });
}

function error(id: JsonRpc["id"], code: number, message: string): void {
  send({ jsonrpc: "2.0", id, error: { code, message } });
}

function handle(message: JsonRpc): void {
  const method = message.method ?? "";
  switch (method) {
    case "initialize":
      result(message.id, {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "simwhere-workshop", version: "0.1.0" },
      });
      return;
    case "notifications/initialized":
    case "initialized":
      return;
    case "ping":
      result(message.id, {});
      return;
    case "tools/list":
      result(message.id, {
        tools: TOOLS.map((name) => ({
          name,
          description: `Workshop operation ${name}. Uses the shared library.`,
          inputSchema: { type: "object", additionalProperties: true },
        })),
      });
      return;
    case "tools/call": {
      const name = String(message.params?.name ?? "");
      const args = (message.params?.arguments ?? {}) as Record<string, unknown>;
      if (!isOperation(name)) {
        result(message.id, {
          content: [{ type: "text", text: JSON.stringify({ ok: false, error: { code: "validation_failed", message: `Unknown tool ${name}` } }) }],
          isError: true,
        });
        return;
      }
      const envelope = invoke(name, args);
      result(message.id, {
        content: [{ type: "text", text: JSON.stringify(envelope) }],
        isError: !envelope.ok,
      });
      return;
    }
    default:
      if (message.id !== undefined) error(message.id, -32601, `Unknown method ${method}`);
  }
}

let buffer = Buffer.alloc(0);

function consume(): void {
  while (true) {
    const headerEnd = buffer.indexOf("\r\n\r\n");
    if (headerEnd === -1) {
      const newline = buffer.indexOf("\n");
      if (newline !== -1 && !buffer.slice(0, newline).toString("utf8").includes("Content-Length")) {
        const line = buffer.slice(0, newline).toString("utf8").trim();
        buffer = buffer.slice(newline + 1);
        if (line) handle(JSON.parse(line) as JsonRpc);
        continue;
      }
      return;
    }
    const header = buffer.slice(0, headerEnd).toString("utf8");
    const match = header.match(/Content-Length:\s*(\d+)/i);
    if (!match) {
      buffer = buffer.slice(headerEnd + 4);
      continue;
    }
    const length = Number(match[1]);
    const start = headerEnd + 4;
    if (buffer.length < start + length) return;
    const body = buffer.slice(start, start + length).toString("utf8");
    buffer = buffer.slice(start + length);
    handle(JSON.parse(body) as JsonRpc);
  }
}

process.stdin.on("data", (chunk) => {
  buffer = Buffer.concat([buffer, chunk]);
  consume();
});

process.stdin.on("end", () => {
  consume();
  process.exit(0);
});
