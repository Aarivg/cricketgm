import { it, expect } from 'vitest';
import { projection } from '../shared/dynasty/potential.ts';
import { overall } from '../shared/dynasty/lineup.ts';
import { newLeague } from './dynasty-helpers.ts';

it('replays projections without using hidden talent or changing the player',()=>{
  const l=newLeague(), p={...Object.values(l.players)[0]!,age:19,role:'BAT' as const,bat:65};
  const before=JSON.stringify(p);
  const x=projection(l,p);
  expect(x).toEqual(projection({...l},{...p,potential:95,profile:{...p.profile,talent:{bat:99,bowl:99}}}));
  expect(JSON.stringify(p)).toBe(before);
  expect(x.pot).toBeGreaterThan(overall(p));
  expect(x.pot).toBeGreaterThanOrEqual(x.median);
  expect(x.high).toBeLessThanOrEqual(95);
  expect(projection(l,{...p,age:39}).pot).toBeLessThan(x.pot);
  expect(projection({...l,developed:l.rules.finalSeason},p).pot).toBe(overall(p));
});
