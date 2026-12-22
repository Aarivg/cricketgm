import { expect, it } from 'vitest';
import { tour, tours, seasonFraction } from '../shared/dynasty/tours.ts';
it.each(tours)('simulates a consistent schedule, knockout and transfer window in %s', (name) => {
  const i = tours.indexOf(name);
  const half = tour(i, 'test', 2028, seasonFraction(i, 0.5)+1e-10),
    full = tour(i, 'test', 2028);
  expect(half.champion).toBe('');
  expect(half.games.filter((m) => m.winner)).toEqual(full.games.slice(0, Math.floor(half.games.length / 2)));
  expect(full.table.some((t) => t.club === full.champion)).toBe(true);
  expect(new Set(full.table.map((t) => t.played)).size).toBe(1);
  expect(full.roster.reduce((s, p) => s + p.runs, 0)).toEqual(full.roster.reduce((s, p) => s + p.against, 0));
  expect(full.transfers.length).toBeGreaterThan(0);
  expect(full.transfers.every((t) => t.from !== t.to)).toBe(true);
  expect(new Set(full.roster.map((p) => p.id)).size).toBe(full.roster.length);
});
