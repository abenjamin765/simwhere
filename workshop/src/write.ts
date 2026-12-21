import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { commitWrites } from "./journal.ts";
import { dumpMdx, KEY_ORDER } from "./mdx.ts";
import type { RecordKind } from "./types.ts";

export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function serializeRecord(
  kind: RecordKind,
  data: Record<string, unknown>,
  body: string,
): string {
  const stored = Object.fromEntries(
    Object.entries(data).filter(([, value]) => value !== undefined),
  );
  return dumpMdx(stored, body, KEY_ORDER[kind]);
}

export function writeRecord(
  path: string,
  kind: RecordKind,
  data: Record<string, unknown>,
  body: string,
): void {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, serializeRecord(kind, data, body), "utf8");
  renameSync(tmp, path);
}

export function writeRecordsAtomic(
  repoRoot: string,
  records: Array<{ path: string; kind: RecordKind; data: Record<string, unknown>; body: string }>,
): void {
  commitWrites(
    repoRoot,
    records.map((record) => ({
      path: record.path,
      contents: serializeRecord(record.kind, record.data, record.body),
    })),
  );
}

export function kindDir(kind: RecordKind): string {
  switch (kind) {
    case "project":
      return "projects";
    case "issue":
      return "issues";
    case "contributor":
      return "contributors";
    case "note":
      return "notes";
    case "evidence":
      return "evidence";
    case "review":
      return "reviews";
    default: {
      const exhaustive: never = kind;
      throw new Error(`Unknown record kind ${exhaustive}`);
    }
  }
}
