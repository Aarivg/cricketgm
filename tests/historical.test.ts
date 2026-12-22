import { it, expect } from 'vitest';
import { historical } from '../shared/dynasty/formats.ts';
import { starts } from '../shared/dynasty/era.ts';
import { playMatch, finishAuction } from '../shared/dynasty/league.ts';
import { openSave } from '../shared/dynasty/save.ts';
import { runAuction, playSeason, toAuction } from './dynasty-helpers.ts';
it('uses regular scorecards and slots for every archive start', () => {
  for (const y of starts) {
    const l = historical('test', y, 'DC');
    const played = playMatch(l);
    expect(played.fixtures[0]!.result?.innings).toHaveLength(2);
    expect(openSave(played).ok).toBe(true);
  }
});
it('brings the next real debut class into a playable offseason', () => {
  const a = toAuction(playSeason(historical('test', 2025, 'MI')));
  expect(a.season).toBe(2026);
  expect(Object.values(a.players).some((p) => p.joined === 2026)).toBe(true);
  expect(openSave(finishAuction(a, runAuction(a))).ok).toBe(true);
}, 60000);
