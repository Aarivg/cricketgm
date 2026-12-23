import { menuKeys, related } from './navigation.ts';
import type { HubTab } from './Shell.tsx';

export type Page =
  | { kind: 'tab'; tab: HubTab }
  | { kind: 'team' | 'player'; id: string }
  | { kind: 'scorecard'; year: number; id: string }
  | { kind: 'missing' };
const aliases: Partial<Record<HubTab, string>> = {
  home: 'dashboard',
  table: 'standings',
  fixtures: 'schedule',
  daily: 'daily-schedule',
};
const slug = (tab: HubTab) => aliases[tab] ?? tab.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
const tabs = new Map([...menuKeys, ...Object.values(related).flat()].map((tab) => [slug(tab), tab]));

export function pagePath(page: Page) {
  switch (page.kind) {
    case 'tab':
      return slug(page.tab);
    case 'missing':
      return 'missing';
    case 'scorecard':
      return 'scorecard/' + page.year + '/' + encodeURIComponent(page.id);
    default:
      return page.kind + '/' + encodeURIComponent(page.id);
  }
}

// Static hosts and downloaded games must always request the original HTML file.
export function leagueURL(solo: boolean, id: string | null, page: Page = { kind: 'tab', tab: 'home' }) {
  return (solo ? '#/league' : '/dynasty') + (id ? '/' + encodeURIComponent(id) + '/' + pagePath(page) : '');
}

export function readLeagueRoute(
  url: Pick<Location, 'pathname' | 'hash'>,
  solo: boolean,
): { id: string | null; page: Page } | null {
  const path = solo ? url.hash : url.pathname;
  const prefix = solo ? '#/league' : '/dynasty';
  if (path !== prefix && !path.startsWith(prefix + '/')) return null;
  const [id, ...parts] = path
    .slice(prefix.length + 1)
    .replace(/\/$/, '')
    .split('/');
  if (id && !/^[\w-]{1,80}$/.test(id)) return null;
  const league = id || null;
  const [kind, arg, last] = parts;
  const tab = tabs.get(kind ?? 'dashboard');
  if (parts.length <= 1 && tab) return { id: league, page: { kind: 'tab', tab } };
  try {
    if (parts.length === 2 && (kind === 'team' || kind === 'player') && arg)
      return { id: league, page: { kind, id: decodeURIComponent(arg) } };
    if (parts.length === 3 && kind === 'scorecard' && arg && /^\d{4}$/.test(arg) && last)
      return { id: league, page: { kind, year: Number(arg), id: decodeURIComponent(last) } };
  } catch {
    /* A malformed escape should never prevent opening the save. */
  }
  return { id: league, page: { kind: 'missing' } };
}
