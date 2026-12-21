import { dumpYaml, parseYaml } from "./yaml.ts";

export interface ParsedMdx {
  data: Record<string, unknown>;
  body: string;
}

export function parseMdx(source: string): ParsedMdx {
  const text = source.replace(/\r\n/g, "\n");
  if (!text.startsWith("---\n")) {
    throw new Error("MDX record is missing YAML frontmatter");
  }
  const end = text.indexOf("\n---\n", 4);
  if (end === -1) {
    throw new Error("MDX record has unclosed YAML frontmatter");
  }
  const yaml = text.slice(4, end);
  const body = text.slice(end + 5).replace(/^\n/, "");
  return { data: parseYaml(yaml), body };
}

export function dumpMdx(
  data: Record<string, unknown>,
  body: string,
  keyOrder: string[],
): string {
  const normalizedBody = body.endsWith("\n") ? body : `${body}\n`;
  return `---\n${dumpYaml(data, keyOrder)}---\n\n${normalizedBody}`;
}

export const KEY_ORDER: Record<string, string[]> = {
  project: [
    "id",
    "title",
    "description",
    "status",
    "milestone",
    "requirements",
    "dependsOn",
    "parallelWith",
    "openDecisions",
    "created",
    "updated",
  ],
  issue: [
    "id",
    "title",
    "description",
    "project",
    "status",
    "priority",
    "type",
    "assignee",
    "claimedBy",
    "claimedAt",
    "claimRevision",
    "revision",
    "requirements",
    "resolves",
    "requiresAccepted",
    "dependsOn",
    "capabilities",
    "paths",
    "verification",
    "created",
    "updated",
  ],
  contributor: [
    "id",
    "title",
    "description",
    "kind",
    "status",
    "capabilities",
    "limitations",
    "reviewAuthority",
  ],
  note: [
    "id",
    "title",
    "description",
    "kind",
    "author",
    "created",
    "relatesTo",
    "resolves",
    "authority",
  ],
  evidence: [
    "id",
    "title",
    "description",
    "kind",
    "issue",
    "requirements",
    "acceptanceCriteria",
    "artifactRefs",
    "revision",
    "revisionUnknown",
    "method",
    "performer",
    "created",
  ],
  review: [
    "id",
    "title",
    "description",
    "issue",
    "reviewer",
    "created",
    "verdict",
    "evidenceConsidered",
    "submissionRevision",
    "submissionRevisionUnknown",
  ],
};
