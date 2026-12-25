import json from './data.json';

export type PullType = 'bug' | 'feature' | 'breaking' | 'refactor' | 'maint';
export type Ending = 'pr' | 'fixed' | 'notplanned' | 'duplicate';
type Day = { d: string; open: number; closed: number; opened: number };
type Issue = { n: number; title: string; created: string; closed: string; cat: Ending; pr: number | null };
type Pull = { n: number; title: string; type: PullType; merged: string; waitDays: number; issues: number[]; add: number; del: number; author: string; release: string };

// Every issue closed and every pull request merged in graphql-java-tools from 2 October to 3 November 2026, from GitHub.
// Days are in UTC. The first day is the one before the work started.
export const { days, releases, issues, pulls } = json as { days: Day[]; releases: { v: string; d: string }[]; issues: Issue[]; pulls: Pull[] };

export const pullTypes: { id: PullType; label: string; colour: string }[] = [
  { id: 'bug', label: 'Bug fix', colour: 'var(--c1)' },
  { id: 'feature', label: 'Feature', colour: 'var(--c2)' },
  { id: 'breaking', label: 'Breaking change', colour: 'var(--c3)' },
  { id: 'refactor', label: 'Refactor and tests', colour: 'var(--c4)' },
  { id: 'maint', label: 'Maintenance', colour: 'var(--c5)' },
];
export const endings: { id: Ending; label: string; colour: string }[] = [
  { id: 'pr', label: 'Fixed by PR', colour: 'var(--c1)' },
  { id: 'fixed', label: 'Already fixed', colour: 'var(--c2)' },
  { id: 'notplanned', label: 'Not planned', colour: 'var(--c3)' },
  { id: 'duplicate', label: 'Duplicate', colour: 'var(--c4)' },
];

const repo = 'https://github.com/graphql-java-kickstart/graphql-java-tools';
export const issueUrl = (n: number) => `${repo}/issues/${n}`;
export const pullUrl = (n: number) => `${repo}/pull/${n}`;

const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' });
  return (iso: string) => formatter.format(new Date(iso));
};
export const shortDay = format({ month: 'short', day: 'numeric' });
export const shortMonth = format({ month: 'short', year: 'numeric' });

export function waited(waitDays: number): string {
  if (waitDays < 1) return waitDays * 24 < 1 ? '< 1 h' : `${Math.round(waitDays * 24)} h`;
  if (waitDays < 60) return `${Math.round(waitDays)} d`;
  return waitDays < 365 ? `${Math.round(waitDays / 30.4)} mo` : `${(waitDays / 365.25).toFixed(1)} y`;
}
