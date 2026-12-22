import { it, expect } from 'vitest';
import { newLeague, runAuction } from './dynasty-helpers.ts';
import { finishAuction, playMatch, simulate } from '../shared/dynasty/league.ts';
import { configure, dutyKeys, takeOver, manage, delegated, autoCaptain } from '../shared/dynasty/office.ts';
import {
  chooseClub,
  matchWindow,
  pendingRight,
  passRight,
  promote,
  negotiate,
  promotionBoard,
} from '../shared/dynasty/affiliate.ts';
import { openSave } from '../shared/dynasty/save.ts';
const seed = newLeague();
const base = finishAuction(seed, runAuction(seed, ['CSK']));
const l = chooseClub(base, 0, 'Sydney Sixers');
it.each(dutyKeys)('preserves manual control of %s in the save', (k) => {
  const manual = takeOver(configure(l, []), k);
  expect(delegated(manual, k)).toBe(false);
  const result = openSave(JSON.parse(JSON.stringify(manual)));
  expect(result.ok && result.league.office?.manual).toEqual([k]);
});
it('keeps existing saves unchanged until opted in and funds operations once', () => {
  expect(manage(l)).toBe(l);
  const first = manage(configure(l, []));
  const again = manage(first);
  expect(first.business?.CSK?.year).toBe(l.season);
  expect(first.career.staff?.['Head coach']).toBeTruthy();
  expect(first.career.budget).toBeGreaterThanOrEqual(0);
  expect(first.office?.log?.length).toBeGreaterThan(2);
  expect(again.career.spent).toBe(first.career.spent);
  expect(autoCaptain(l, Object.keys(l.players).slice(0, 11))?.id).toBeTruthy();
  expect(openSave(playMatch(first)).ok).toBe(true);
});
it('resolves competing affiliate bids and includes compensation only on a rival signing', () => {
  const teams = Object.fromEntries(Object.entries(l.teams).map(([id, t]) => [id, { ...t, purse: 5000 }]));
  const players = Object.fromEntries(
    Object.entries(l.players).map(([id, p]) => [
      id,
      p.contract && p.contract.teamId !== l.userTeam ? { ...p, contract: null } : p,
    ]),
  );
  const offered = matchWindow({
    ...l,
    players,
    teams,
    fixtures: l.fixtures.map((f) =>
      f.round <= 3 ? { ...f, result: { winner: f.home } as NonNullable<typeof f.result> } : f,
    ),
  });
  const r = pendingRight(offered)!;
  expect(r.offers.length).toBe(3);
  const passed = passRight(offered, r.id);
  expect(passed.affiliate!.reserve).toBeGreaterThan(600);
  expect(pendingRight(passed)).toBeUndefined();
  expect(() => passRight(passed, r.id)).toThrow();
  expect(promote(offered, r.id, r.salary).players[r.p!.id]?.contract?.teamId).toBe('CSK');
  expect(() => negotiate(l, promotionBoard(l).find((x) => !x.issue)!.member.id, 5, 3)).toThrow();
});
it('stops at a matchday boundary', () => {
  const result = [...simulate(l, 'day')].at(-1)!;
  expect(new Set(result.fixtures.filter((f) => f.result).map((f) => f.date)).size).toBe(1);
});
