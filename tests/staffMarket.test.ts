import { it, expect } from 'vitest';
import { newLeague, runAuction } from './dynasty-helpers.ts';
import { finishAuction, playMatch } from '../shared/dynasty/league.ts';
import { hire } from '../shared/dynasty/management.ts';
import { candidates, terms } from '../shared/dynasty/staff.ts';
import { openSave } from '../shared/dynasty/save.ts';
it('reserves guaranteed pay and prevents rival double hiring', () => {
  const start = newLeague(),
    l = finishAuction(start, runAuction(start));
  l.rules = { ...l.rules, ipl: true };
  const role = 'Head coach',
    c = candidates(l, role)[0]!;
  const quote = terms(l, role, c.name, c.cost, 2);
  expect(() => hire(l, role, c.name, 2, quote.floor - 1)).toThrow(/counters/);
  const signed = hire(l, role, c.name, 2, quote.floor);
  expect(signed.career.budget).toBe(l.career.budget - quote.total);
  const game = playMatch(signed);
  expect(game.hirings!.length).toBeGreaterThan(0);
  expect(new Set(game.hirings!.map((h) => h.name).concat(c.name)).size).toBe(game.hirings!.length + 1);
  expect(openSave(game).ok).toBe(true);
}, 60000);
