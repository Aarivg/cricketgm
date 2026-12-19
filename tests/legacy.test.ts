import { expect, it } from 'vitest';
import { playTo } from './dynasty-helpers.ts';
import { franchiseLegacy } from '../shared/dynasty/legacy.ts';

it('reconstructs a franchise without counting other clubs or duplicating the recap',()=>{
  const l=playTo(2027);
  const h=franchiseLegacy(l,l.history[0]!.champion);
  expect(h.titles.length).toBe(1);
  expect(h.xi).toHaveLength(11);
  expect(new Set(h.numbers.values()).size).toBe(h.numbers.size);
  expect([...h.meetings.values()].reduce((n,r)=>n+r.wins+r.losses,0)).toBe(
    l.fixtures.filter(f=>[f.home,f.away].includes(l.history[0]!.champion)).length);
  expect(h.classics.some(f=>f.stage==='F')).toBe(true);
},60000);
