import { cpSync, mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findRepoRoot } from "../src/paths.ts";

export function copyRepoFixture(): string {
  const root = findRepoRoot();
  const dest = mkdtempSync(join(tmpdir(), "workshop-"));
  mkdirSync(join(dest, "simwhere-docs"), { recursive: true });
  cpSync(join(root, "AGENTS.md"), join(dest, "AGENTS.md"));
  cpSync(join(root, "simwhere-docs/handbook"), join(dest, "simwhere-docs/handbook"), {
    recursive: true,
  });
  cpSync(join(root, "simwhere-docs/schemas"), join(dest, "simwhere-docs/schemas"), {
    recursive: true,
  });
  cpSync(join(root, "simwhere-docs/assets"), join(dest, "simwhere-docs/assets"), {
    recursive: true,
  });
  cpSync(join(root, "workshop/data"), join(dest, "workshop/data"), { recursive: true });
  return dest;
}
