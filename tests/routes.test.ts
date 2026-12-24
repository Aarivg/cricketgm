import { describe, expect, it } from 'vitest';
import { menuKeys, related } from '../client/src/dynasty/navigation.ts';
import { leagueURL, readLeagueRoute, type Page } from '../client/src/dynasty/routes.ts';

const tabs = [...menuKeys, ...Object.values(related).flat()];
const pages: Page[] = [
  { kind: 'world', year: 2027, competition: 2, entity: 'club', id: 'London Spirit' },
  { kind: 'world', year: 2028, competition: 7, entity: 'match', id: '0' },
  { kind: 'world', year: 2029, competition: 0, entity: 'player', id: 'id/#42' },
  { kind: 'international', country: 'South Africa', date: '2029-01-01' },
  ...tabs.map((tab) => ({ kind: 'tab' as const, tab })),
  { kind: 'player', id: 'Cricketer #1/50%?' },
  { kind: 'team', id: 'DC' },
  { kind: 'scorecard', year: 2027, id: 'A:B/2' },
];

describe.each([true, false])('League routes (static = %s)', (solo) => {
  const base = solo ? 'https://aarivg.github.io/cricketgm/?v=1' : 'http://localhost:3000/';
  it('round trips every page without collisions or changing the static file URL', () => {
    for (const page of pages) {
      const url = new URL(leagueURL(solo, 'save-123', page), base);
      expect(readLeagueRoute(url, solo)).toEqual({ id: 'save-123', page });
      if (solo) expect(url.href.split('#')[0]).toBe(base);
    }
  });
  it('distinguishes the selector, legacy saves, malformed links and other game modes', () => {
    const root = leagueURL(solo, null);
    const parse = (suffix: string) => readLeagueRoute(new URL(root + suffix, base), solo);
    expect(parse('')?.id).toBeNull();
    expect(parse('/abc/')?.page).toEqual({ kind: 'tab', tab: 'home' });
    for (const suffix of ['/player/%ZZ', '/team/', '/scorecard/oops/a', '/constructor', '/roster/extra']) {
      expect(parse('/abc' + suffix)).toEqual({ id: 'abc', page: { kind: 'missing' } });
    }
    expect(readLeagueRoute(new URL('/room/ABCDE', base), solo)).toBeNull();
  });
});
