import { expect, it } from 'vitest';
import { newLeague, runAuction } from './dynasty-helpers.ts';
import { finishAuction, playMatch } from '../shared/dynasty/league.ts';
import { newsroom, powerRankings } from '../shared/dynasty/news.ts';

it('publishes only played scorecards and ranks every club from results',()=>{
  const a=newLeague(), start=finishAuction(a,runAuction(a));
  expect(powerRankings(start).rows).toEqual([]);
  const l=playMatch(start);
  const reports=newsroom(l).filter(s=>s.match);
  expect(reports).toHaveLength(1);
  expect(reports[0]!.title).toContain(l.fixtures[0]!.result!.winner);
  expect(powerRankings(l).rows[0]!.id).toBe(l.fixtures[0]!.result!.winner);
});
