import { expect, it } from 'vitest';
import { playerTotals } from '../shared/dynasty/clubStats.ts';
import { finishAuction, setWatch, toggleShortlist } from '../shared/dynasty/league.ts';
import { makeExport, readExport } from '../shared/dynasty/save.ts';
import { newLeague, runAuction } from './dynasty-helpers.ts';

it('adds a persistent shortlist to old leagues independently of auction targets', () => {
  const l = newLeague(), id = l.auction!.setup.order[0]!.playerId;
  expect(l.shortlist).toBeUndefined();
  const watched = toggleShortlist(setWatch(l, [id]), id);
  const season = finishAuction(watched, runAuction(watched));
  expect(season.watch).toEqual([]);
  const save = readExport(makeExport(season, null, new Date().toISOString()));
  if (!save.ok) throw new Error(save.message);
  expect(save.league.shortlist).toEqual([id]);
  expect(toggleShortlist(save.league, id).shortlist).toEqual([]);
  expect(() => toggleShortlist(l, 'absent')).toThrow();
});

it('filters by team and season without double counting midseason trades', () => {
  const p = Object.values(newLeague().players)[0]!;
  const first = { teamId:'DC', season:2027, m:1, inn:1, runs:66, balls:40, outs:0, hs:66,
    fours:4, sixes:3, bowlBalls:12, conceded:21, wkts:2, bestW:2, bestR:21 };
  const second = { ...first, teamId:'RCB', runs:20, hs:20, wkts:0 };
  p.seasons = [{ ...second, m:2, runs:86, hs:66, wkts:2, stints:[first,second] }, { ...second, season:2028 }];
  expect(playerTotals(p)).toMatchObject({ matches:3, runs:106, high:66, wickets:2 });
  expect(playerTotals(p,2027)).toMatchObject({ matches:2, clubs:'DC / RCB', runs:86 });
  expect(playerTotals(p,0,'RCB')).toMatchObject({ matches:2, runs:40, high:20, wickets:0 });
  expect(playerTotals(p,2028,'DC').matches).toBe(0);
});
