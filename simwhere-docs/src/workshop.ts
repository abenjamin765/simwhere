import {
  coverageView,
  directorInbox,
  getIssue,
  getProject,
  inspectIssueView,
  listContributors,
  listIssues,
  listProjects,
  loadWorkspace,
} from '../../workshop/src/library.ts';
import { findRepoRoot } from '../../workshop/src/paths.ts';

const repoRoot = findRepoRoot();

export function workshopProjects() {
  const result = listProjects({}, { repoRoot });
  return result.ok ? result.data.projects : [];
}

export function workshopIssues() {
  const result = listIssues({}, { repoRoot });
  return result.ok ? result.data.issues : [];
}

export function workshopProject(id: string) {
  const result = getProject({ id }, { repoRoot });
  return result.ok ? result.data : null;
}

export function workshopIssue(id: string) {
  const result = inspectIssueView(id, { repoRoot });
  return result.ok ? result.data : null;
}

export function workshopCoverage() {
  const result = coverageView({ repoRoot });
  return result.ok ? result.data : { requirements: [], gaps: [] };
}

export function workshopInbox() {
  const result = directorInbox({ repoRoot });
  return result.ok ? result.data.items : [];
}

export function workshopIssueRecord(id: string) {
  const result = getIssue({ id }, { repoRoot });
  return result.ok ? result.data : null;
}

export function workshopNotes() {
  return [...loadWorkspace(repoRoot).notes.values()];
}

export function workshopEvidence() {
  return [...loadWorkspace(repoRoot).evidence.values()];
}

export function workshopReviews() {
  return [...loadWorkspace(repoRoot).reviews.values()];
}

export function workshopContributors() {
  const result = listContributors({}, { repoRoot });
  return result.ok ? result.data.contributors : [];
}
