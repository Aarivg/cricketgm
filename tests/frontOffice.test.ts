import { playMatch } from '../shared/dynasty/league.ts';
import { expect, it } from 'vitest';
import { newLeague, runAuction, playSeason, toAuction, leagueProblems } from './dynasty-helpers.ts';
import { finishAuction } from '../shared/dynasty/league.ts';
import { openSave } from '../shared/dynasty/save.ts';
import { invest, hire } from '../shared/dynasty/management.ts';
import { candidates } from '../shared/dynasty/staff.ts';
import { cycle } from '../shared/dynasty/trades.ts';
import { squadOf } from '../shared/dynasty/owners.ts';
it('funds staff, settles a legal three-club cycle and migrates 2029 auction limits', () => {
  const start = newLeague();
  const l = finishAuction(start, runAuction(start));
  const played = playMatch(l);
  expect(Object.values(played.players).some((p) => p.seasons.some((s) => s.wpa))).toBe(true);
  expect(openSave(played).ok).toBe(true);
  const hired = hire(invest(l, 'Scouting'), 'Scout', candidates(l, 'Scout')[0]!.name);
  expect(hired.career.budget).toBeLessThan(l.career.budget - 50);
  expect(() => cycle(l, ['', '', ''])).toThrow();
  function deal() {
    for (const a of squadOf(hired, l.userTeam))
      for (const b of squadOf(hired, 'DC'))
        for (const c of squadOf(hired, 'MI')) {
          if (a.contract!.salary !== b.contract!.salary || b.contract!.salary !== c.contract!.salary) continue;
          try {
            return cycle(hired, [a.id, b.id, c.id], 50);
          } catch {
            continue;
          }
        }
    throw Error('No valid swap');
  }
  const result = deal();
  expect(result.career.playoffEscrow).toBe(50);
  expect(leagueProblems(result)).toEqual([]);
  expect(openSave(result).ok).toBe(true);
  const mega = toAuction(playSeason(result));
  expect([mega.rules.squad.maxOverseas, mega.rules.lineup.maxOverseas]).toEqual([8, 5]);
  const next = toAuction(playSeason(finishAuction(mega, runAuction(mega))));
  expect([next.rules.squad.maxOverseas, next.rules.lineup.maxOverseas]).toEqual([10, 6]);
  const old = structuredClone(next);
  old.rules.squad.maxOverseas = old.auction!.setup.limits.maxOverseas = 8;
  old.rules.lineup.maxOverseas = 5;
  const save = openSave(old);
  expect(save.ok && save.league.auction?.setup.limits.maxOverseas).toBe(10);
}, 120000);
