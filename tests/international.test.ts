import { expect, it } from 'vitest';
import { nation, internationalSeason } from '../shared/dynasty/international.ts';
import { newLeague } from './dynasty-helpers.ts';
import { capped } from '../shared/dynasty/market.ts';

it('uses known cricketers only and records selections once',()=>{
  const l=newLeague();
  expect(Object.values(l.players).filter(p=>!nation(p))).toEqual([]);
  const players=internationalSeason(l);
  const selected=Object.values(players).filter(p=>p.international?.length);
  expect(selected.length).toBeGreaterThan(15);
  expect(selected.every(p=>capped(p) && p.international![0]!.cupRuns<=p.international![0]!.runs)).toBe(true);
  expect(selected.filter(p=>nation(p)==='India' && p.international![0]!.captain)).toHaveLength(1);
  expect(selected.find(p=>p.name==='Nicholas Pooran')).toBeUndefined();
  expect(internationalSeason({...l,players})).toEqual(players);
});
