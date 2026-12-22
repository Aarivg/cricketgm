import { expect, it } from 'vitest';
import { historical } from '../shared/dynasty/formats.ts';
import { playMatch } from '../shared/dynasty/league.ts';
import { curve } from '../shared/dynasty/wins.ts';
import type { LiveBall } from '../shared/dynasty/match.ts';
import { openSave } from '../shared/dynasty/save.ts';
it('reproduces both innings without exposing future deliveries and persists the estimate', () => {
  const feed: LiveBall[] = [];
  const l = playMatch(historical('test', 2018, 'MI'), feed);
  const result = l.fixtures[0]!.result!;
  expect(result.odds).toEqual(curve(feed, 120));
  expect(result.odds![0]).toBe(50);
  expect(result.odds!.at(-1)).toBe(result.superOver ? 50 : result.winner === result.innings[0].teamId ? 100 : 0);
  const saved = openSave(l);
  expect(saved.ok && saved.league.fixtures[0]!.result!.odds).toEqual(result.odds);
  expect(Object.values(l.players).some((p) => p.seasons[0]?.firstWpa)).toBe(true);
});
