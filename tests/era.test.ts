import { customLeague, roster, remaining } from '../shared/dynasty/era.ts';
import { it, expect } from 'vitest';
import { begin, clubs, market, season, starts, sell } from '../shared/dynasty/era.ts';
it('opens all historical starts and processes only real entrants', () => {
  for (const y of starts) {
    const e = begin(y, clubs(y)[0]!, 'test');
    expect(e.teams.length).toBeGreaterThanOrEqual(8);
    const a = season(e);
    expect(a.history[0]!.table.every((t) => t.g === 2 * (a.teams.length - 1))).toBe(true);
    const p = market(a)[0]!;
    expect(p.clubs[y + 1]).toBeTruthy();
    expect(sell(a, p, 500).owners[p.id]).not.toBe('');
  }
});

it('runs promotion, expansion and legal opening XIs', () => {
  let e = customLeague(
    {
      teams: Array.from({ length: 18 }, (_, i) => 'Club ' + i),
      cap: 12000,
      rounds: 1,
      spots: 8,
      color: '#123456',
      tiers: true,
      expand: true,
      retain: 3,
    },
    'mock',
  );
  for (let i = 0; i < 2; i++) e = season(e);
  expect(e.teams.length).toBe(20);
  for (const t of e.teams) {
    expect(roster(e, t)).toHaveLength(11);
    expect(remaining(e, t)).toBeGreaterThan(0);
  }
}, 30000);
