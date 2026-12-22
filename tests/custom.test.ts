import { it, expect } from 'vitest';
import { customDynasty } from '../shared/dynasty/formats.ts';
import { finishAuction } from '../shared/dynasty/league.ts';
import { openSave } from '../shared/dynasty/save.ts';
import { runAuction, playSeason, toAuction } from './dynasty-helpers.ts';
it('promotes and relegates clubs after a full custom season and supports odd divisions', () => {
  const a = customDynasty('test', {
    teams: Array.from({ length: 9 }, (_, i) => 'Club ' + i),
    cap: 12000,
    rounds: 1,
    spots: 4,
    tiers: true,
    color: '#1266cb',
    expand: true,
    retain: 3,
  });
  expect(openSave(a).ok).toBe(true);
  const l = finishAuction(a, runAuction(a));
  expect(l.fixtures).toHaveLength(16);
  const end = playSeason(l),
    next = toAuction(end);
  expect(next.rules.format!.upper).toContain(end.history[0]!.table[5]!.teamId);
  expect(openSave(next).ok).toBe(true);
}, 90000);
