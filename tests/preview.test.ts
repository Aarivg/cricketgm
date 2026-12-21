import { it,expect } from 'vitest';
import { finishAuction,playMatch } from '../shared/dynasty/league.ts';
import { newLeague,runAuction } from './dynasty-helpers.ts';
import { openSave } from '../shared/dynasty/save.ts';
import { preseason } from '../shared/dynasty/preview.ts';

it('keeps preseason odds fixed after games and conserves wins, titles and playoff spots',()=>{
  const start=newLeague(),l=finishAuction(start,runAuction(start));
  const snapshot=preseason(l);
  expect(l.previews).toEqual([snapshot]);
  expect(snapshot.rows.reduce((n,r)=>n+r.wins,0)).toBeCloseTo(70);
  expect(snapshot.rows.reduce((n,r)=>n+r.title,0)).toBeCloseTo(100);
  expect(snapshot.rows.reduce((n,r)=>n+r.top,0)).toBeCloseTo(400);
  expect(snapshot.picks.length).toBeGreaterThan(0);
  const next=playMatch(l);
  const saved=openSave(JSON.parse(JSON.stringify(next)));
  expect(saved.ok && saved.league.previews).toEqual([snapshot]);
});
