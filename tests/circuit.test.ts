import { expect, it } from 'vitest';
import { domestic } from '../shared/dynasty/development.ts';
import { newLeague } from './dynasty-helpers.ts';

it('accumulates the same real-player performances across rounds and respects eligibility',()=>{
  const p = {...Object.values(newLeague().players).find(x=>!x.overseas)!,age:19};
  const mid = domestic(p,2027,'abc',5,14), end = domestic(p,2027,'abc');
  expect(domestic(p,2027,'abc',8,16)).toEqual(domestic(p,2027,'abc',9,18));
  expect(domestic(p,2027,'abc',18,18)).toEqual(end);
  expect(mid.map(d=>d.event)).toContain('U19');
  expect(domestic({...p,age:20},2027,'abc').map(d=>d.event)).not.toContain('U19');
  mid.forEach((d,i)=>{
    expect(end[i]!.runs).toBeGreaterThanOrEqual(d.runs);
    expect(end[i]!.wickets).toBeGreaterThanOrEqual(d.wickets);
  });
  expect(domestic({...p,origin:'prospect'},2027,'abc')).toEqual([]);
});
