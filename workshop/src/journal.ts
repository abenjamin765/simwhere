import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export interface JournalWrite {
  path: string;
  contents: string;
}

function journalPath(repoRoot: string): string {
  return join(repoRoot, "workshop/data/pending-writes.json");
}

export function recoverPendingWrites(repoRoot: string): void {
  const path = journalPath(repoRoot);
  if (!existsSync(path)) return;
  const pending = JSON.parse(readFileSync(path, "utf8")) as { writes: JournalWrite[] };
  for (const write of pending.writes) {
    mkdirSync(dirname(write.path), { recursive: true });
    const tmp = `${write.path}.tmp`;
    writeFileSync(tmp, write.contents, "utf8");
    renameSync(tmp, write.path);
  }
  unlinkSync(path);
}

export function commitWrites(repoRoot: string, writes: JournalWrite[]): void {
  const path = journalPath(repoRoot);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify({ writes }, null, 2)}\n`, "utf8");
  recoverPendingWrites(repoRoot);
}
