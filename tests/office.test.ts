import { it, expect } from 'vitest';
import { newLeague, runAuction } from './dynasty-helpers.ts';
import { finishAuction, playMatch, simulate } from '../shared/dynasty/league.ts';
import {
  loanPlan,
  setLoanHelp,
  configure,
  dutyKeys,
  takeOver,
  manage,
  delegated,
  autoCaptain,
} from '../shared/dynasty/office.ts';
import {
  chooseClub,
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
it('clears obsolete affiliate offers on load without taking a player or changing the purse', () => {
  const saved = openSave({...l,rights:{old:{year:l.season,bid:0,ask:50,round:2,rival:'MI'}}});
  expect(saved.ok).toBe(true);
  if (!saved.ok) return;
  expect(saved.league.rights).toBeUndefined();
  expect(saved.league.teams.CSK!.purse).toBe(l.teams.CSK!.purse);
  expect(saved.league.affiliate!.academy).toEqual(l.affiliate!.academy);
});
it('stops at a matchday boundary', () => {
  const result = [...simulate(l, 'day')].at(-1)!;
  expect(new Set(result.fixtures.filter((f) => f.result).map((f) => f.date)).size).toBe(1);
});
it('automates one free reserve loan without changing other preferences or choosing protected players', () => {
  const ready = setLoanHelp(l, true);
  expect(dutyKeys.filter((k) => delegated(ready, k))).toEqual(['affiliate']);
  const plan = loanPlan(ready)!;
  expect(plan.player.age).toBeLessThanOrEqual(23);
  const first = manage(ready);
  expect(first.players[plan.player.id]!.onLoan).toBe(true);
  expect(first.career.budget).toEqual(l.career.budget);
  expect(manage(first).affiliate!.moves).toHaveLength(1);
  expect(loanPlan({ ...ready, protectedPlayers: [plan.player.id] })?.player.id).not.toBe(plan.player.id);
  expect(manage(setLoanHelp(ready, false)).affiliate!.moves).toHaveLength(0);
  const loaded = openSave(
    JSON.parse(JSON.stringify({ ...first, affiliate: { ...first.affiliate!, autoPass: true } })),
  );
  expect(loaded.ok && loaded.league.affiliate?.autoPass).toBe(true);
});
