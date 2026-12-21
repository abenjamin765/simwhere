import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import { recoverPendingWrites } from "./journal.ts";
import { parseMdx } from "./mdx.ts";
import { findRepoRoot, workshopPaths } from "./paths.ts";
import type { LoadedRecord, RecordKind, Workspace } from "./types.ts";

const KIND_DIRS: Record<RecordKind, string> = {
  project: "projects",
  issue: "issues",
  contributor: "contributors",
  note: "notes",
  evidence: "evidence",
  review: "reviews",
};

function listMdx(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith(".mdx") && name !== "index.mdx")
    .map((name) => join(dir, name))
    .sort();
}

function walkMdx(dir: string, files: string[] = []): string[] {
  if (!existsSync(dir)) return files;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walkMdx(path, files);
    else if (entry.name.endsWith(".mdx")) files.push(path);
  }
  return files;
}

export function pagePathFromFile(handbookRoot: string, file: string): string {
  return relative(handbookRoot, file)
    .replace(/\\/g, "/")
    .replace(/\.mdx$/, "")
    .replace(/\/index$/, "");
}

export function slugify(heading: string): string {
  return heading
    .trim()
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-");
}

function extractHeadings(body: string): string[] {
  const headings: string[] = [];
  for (const line of body.split("\n")) {
    const match = line.match(/^#{1,6}\s+(.+)$/);
    if (match) headings.push(slugify(match[1]));
  }
  return headings;
}

function extractRequirementIds(body: string): string[] {
  const ids = new Set<string>();
  for (const match of body.matchAll(/\bid=["'](REQ-[A-Z0-9-]+)["']/g)) {
    ids.add(match[1]);
  }
  for (const match of body.matchAll(/\b(REQ-[A-Z0-9-]+)\b/g)) {
    ids.add(match[1]);
  }
  return [...ids].sort();
}

function extractIds(text: string, pattern: RegExp): Set<string> {
  return new Set([...text.matchAll(pattern)].map((match) => match[0]));
}

function loadKind(
  workshopRoot: string,
  kind: RecordKind,
  duplicates: Array<{ id: string; first: string; second: string }>,
): Map<string, LoadedRecord> {
  const records = new Map<string, LoadedRecord>();
  for (const path of listMdx(join(workshopRoot, KIND_DIRS[kind]))) {
    const parsed = parseMdx(readFileSync(path, "utf8"));
    const id = String(parsed.data.id ?? "");
    const key = id || path;
    const existing = records.get(key);
    if (existing) {
      duplicates.push({ id: key, first: existing.path, second: path });
    }
    records.set(key, { kind, path, data: parsed.data, body: parsed.body });
  }
  return records;
}

export function loadWorkspace(repoRoot = findRepoRoot()): Workspace {
  recoverPendingWrites(repoRoot);
  const paths = workshopPaths(repoRoot);
  const handbookPages = new Map<
    string,
    { path: string; title: string; headings: string[]; requirementIds: string[]; body: string }
  >();
  const requirementIds = new Set<string>();
  const duplicateIds: Array<{ id: string; first: string; second: string }> = [];

  for (const file of walkMdx(paths.handbookRoot).sort()) {
    const parsed = parseMdx(readFileSync(file, "utf8"));
    const page = pagePathFromFile(paths.handbookRoot, file);
    const ids = extractRequirementIds(parsed.body);
    for (const id of ids) requirementIds.add(id);
    handbookPages.set(page === "index" ? "" : page, {
      path: file,
      title: String(parsed.data.title ?? page),
      headings: extractHeadings(parsed.body),
      requirementIds: ids,
      body: parsed.body,
    });
  }

  const decisionsText = existsSync(join(paths.handbookRoot, "decisions/index.mdx"))
    ? readFileSync(join(paths.handbookRoot, "decisions/index.mdx"), "utf8")
    : "";
  const modelText = existsSync(join(paths.handbookRoot, "world/model.mdx"))
    ? readFileSync(join(paths.handbookRoot, "world/model.mdx"), "utf8")
    : "";
  const roadmapText = existsSync(join(paths.handbookRoot, "roadmap/index.mdx"))
    ? readFileSync(join(paths.handbookRoot, "roadmap/index.mdx"), "utf8")
    : "";
  const openText = existsSync(join(paths.workshopRoot, "open-decisions.mdx"))
    ? readFileSync(join(paths.workshopRoot, "open-decisions.mdx"), "utf8")
    : "";

  const capabilitiesFile = join(paths.dataRoot, "capabilities.json");
  const capabilities = existsSync(capabilitiesFile)
    ? new Set<string>(
        (JSON.parse(readFileSync(capabilitiesFile, "utf8")) as { capabilities: string[] })
          .capabilities,
      )
    : new Set<string>();

  const authFile = join(paths.dataRoot, "authorization.json");
  const authorizedProposals = existsSync(authFile)
    ? new Set<string>(
        (
          JSON.parse(readFileSync(authFile, "utf8")) as {
            implementationAuthorized?: string[];
          }
        ).implementationAuthorized ?? [],
      )
    : new Set<string>();

  const proposals = extractIds(decisionsText, /\bP-\d{3}\b/g);
  const adoptedProposals = new Set<string>();
  const acceptedSection = decisionsText.split("## Proposed")[0] ?? decisionsText;
  for (const id of extractIds(acceptedSection, /\bP-\d{3}\b/g)) {
    adoptedProposals.add(id);
  }

  return {
    repoRoot,
    docsRoot: paths.docsRoot,
    handbookRoot: paths.handbookRoot,
    workshopRoot: paths.workshopRoot,
    schemaRoot: paths.schemaRoot,
    projects: loadKind(paths.workshopRoot, "project", duplicateIds),
    issues: loadKind(paths.workshopRoot, "issue", duplicateIds),
    contributors: loadKind(paths.workshopRoot, "contributor", duplicateIds),
    notes: loadKind(paths.workshopRoot, "note", duplicateIds),
    evidence: loadKind(paths.workshopRoot, "evidence", duplicateIds),
    reviews: loadKind(paths.workshopRoot, "review", duplicateIds),
    duplicateIds,
    handbookPages,
    decisions: extractIds(decisionsText, /\bD-\d{3}\b/g),
    proposals,
    adoptedProposals,
    invariants: extractIds(modelText, /\bI(?:[1-9]|1[0-5])\b/g),
    milestones: extractIds(roadmapText, /\bM[0-5]\b/g),
    openDecisions: extractIds(openText, /\bOD-W\d+\b/g),
    requirementIds,
    capabilities,
    authorizedProposals,
  };
}

export function allRecords(workspace: Workspace): LoadedRecord[] {
  return [
    ...workspace.projects.values(),
    ...workspace.issues.values(),
    ...workspace.contributors.values(),
    ...workspace.notes.values(),
    ...workspace.evidence.values(),
    ...workspace.reviews.values(),
  ];
}

export function nextId(prefix: string, ids: Iterable<string>, width = 4): string {
  let max = 0;
  const re = new RegExp(`^${prefix}-(\\d+)$`);
  for (const id of ids) {
    const match = id.match(re);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `${prefix}-${String(max + 1).padStart(width, "0")}`;
}
