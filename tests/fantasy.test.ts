import { it, expect } from 'vitest';
import { newLeague, runAuction, leagueProblems } from './dynasty-helpers.ts';
import { finishAuction, playMatch } from '../shared/dynasty/league.ts';
import { commitFantasy, draftRestriction, fantasyBoard } from '../shared/dynasty/fantasy.ts';
import { openSave } from '../shared/dynasty/save.ts';
import type { League } from '../shared/dynasty/types.ts';
const opening = newLeague('snake', 'DC');
const l = finishAuction(opening, runAuction(opening));
const board = fantasyBoard(l, []);
const first = board.available.at(-1)!;
const completed = fantasyBoard(l, [first.id], true);
const ids = completed.picks.filter((p) => p.team === l.userTeam).map((p) => p.player.id);
it('uses a snake order and respects custom picks and undo', () => {
  expect(completed.picks.slice(0, 10).map((p) => p.team)).toEqual(board.order);
  expect(completed.picks.slice(10, 20).map((p) => p.team)).toEqual([...board.order].reverse());
  expect(ids[0]).toEqual(first.id);
  expect(fantasyBoard(l, ids.slice(0, -1)).available.map((p) => p.id)).toContain(ids.at(-1));
  expect(fantasyBoard(l, ids).picks).toEqual(completed.picks);
});
it('rejects unavailable, duplicate, incomplete or out-of-window drafts', () => {
  expect(() => fantasyBoard(l, ['missing'])).toThrow();
  expect(() => fantasyBoard(l, [first.id, first.id])).toThrow();
  expect(() => commitFantasy(l, [])).toThrow();
  expect(() => fantasyBoard(opening, [])).toThrow();
  expect(draftRestriction(playMatch(l))).toBeTruthy();
});
it('preserves real players, team payroll, eligibility and playable saves', () => {
  const next = commitFantasy(l, ids);
  expect(draftRestriction(next)).toContain('completed');
  expect(leagueProblems(next)).toEqual([]);
  expect(Object.keys(next.players)).toEqual(Object.keys(l.players));
  const roster = (x: League, id: string) => Object.values(x.players).filter((p) => p.contract?.teamId === id);
  for (const id of board.order) {
    const summary = (x: League) => [
      roster(x, id)
        .map((p) => p.contract!.salary)
        .sort(),
      roster(x, id)
        .map((p) => p.role + String(p.overseas))
        .sort(),
      x.teams[id]!.purse,
    ];
    expect(summary(next)).toEqual(summary(l));
  }
  expect(
    roster(next, l.userTeam)
      .map((p) => p.id)
      .sort(),
  ).toEqual([...ids].sort());
  const saved = openSave(JSON.parse(JSON.stringify(next)));
  expect(saved.ok).toBe(true);
  if (saved.ok) expect(leagueProblems(playMatch(saved.league))).toEqual([]);
});
