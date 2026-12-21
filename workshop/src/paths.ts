import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function findRepoRoot(start = process.cwd()): string {
  let current = resolve(start);
  while (true) {
    if (
      existsSync(join(current, "AGENTS.md")) &&
      existsSync(join(current, "simwhere-docs"))
    ) {
      return current;
    }
    const parent = dirname(current);
    if (parent === current) {
      const fromModule = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
      if (
        existsSync(join(fromModule, "AGENTS.md")) &&
        existsSync(join(fromModule, "simwhere-docs"))
      ) {
        return fromModule;
      }
      throw new Error("Could not find the Simwhere repository root");
    }
    current = parent;
  }
}

export function workshopPaths(repoRoot: string) {
  const docsRoot = join(repoRoot, "simwhere-docs");
  return {
    repoRoot,
    docsRoot,
    handbookRoot: join(docsRoot, "handbook"),
    workshopRoot: join(docsRoot, "handbook/workshop"),
    schemaRoot: join(docsRoot, "schemas/workshop"),
    dataRoot: join(repoRoot, "workshop/data"),
  };
}
