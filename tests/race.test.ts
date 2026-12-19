import { it,expect } from 'vitest';
import { raceBounds, raceStatus, clinchScenario } from '../shared/dynasty/race.ts';
import type { Fixture, TableRow } from '../shared/dynasty/types.ts';

it('proves qualification only if the worst tiebreak still qualifies',()=>{
  const rows=[11,10,9,7,7,4].map((wins,i)=>({teamId:'ABCDEF'[i],wins,rank:i+1} as TableRow));
  const open=[{id:'last',home:'D',away:'E'} as Fixture];
  expect(raceStatus(raceBounds(rows,open)[3]!,4)).toBe('In contention');
  expect(clinchScenario(rows,open,'D',4)).toContain('win against E');
  expect(raceStatus(raceBounds(rows,open)[5]!,4)).toBe('Eliminated');
  expect(raceStatus(raceBounds(rows,open)[0]!,6)).toBe('Bye secured');
  expect(raceStatus(raceBounds(rows,[])[3]!,4)).toBe('Qualified');
});
