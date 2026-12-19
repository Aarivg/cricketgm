import { it,expect } from 'vitest';
import { rivalry } from '../shared/dynasty/rivalry.ts';
import { finishAuction, playMatch } from '../shared/dynasty/league.ts';
import { newLeague, runAuction } from './dynasty-helpers.ts';

it('tracks previous meetings symmetrically without using future results',()=>{
  const start = newLeague(), l=playMatch(finishAuction(start,runAuction(start)));
  const {home,away} = l.fixtures[0]!;
  const a=rivalry(l,home,away), b=rivalry(l,away,home);
  expect(a.rating).toBe(b.rating);
  expect(a.wins+b.wins).toBe(1);
  expect(rivalry(l,home,away,0).wins).toBe(0);
  expect(rivalry(l,'CSK','MI').premium).toBeGreaterThan(0);
});
