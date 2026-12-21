import { expect,it } from 'vitest';
import { newLeague } from './dynasty-helpers.ts';
import { happiness } from '../shared/dynasty/morale.ts';
import { agentTerms } from '../shared/dynasty/career.ts';
import type { Fixture } from '../shared/dynasty/types.ts';

it('requires sustained frustration and carries negotiations across the offseason',()=>{
  const l=newLeague(),p={...Object.values(l.players).find(p=>p.contract?.teamId===l.userTeam)!,role:'BAT' as const, bat:85,availableAfter:null};
  p.contract={...p.contract!,salary:50};
  l.fixtures=Array.from({length:9},(_,i)=>({home:l.userTeam,away:'MI',date:'2027-04-0'+(i+1),stage:'league',result:{winner:'MI',innings:[]}} as unknown as Fixture));
  const mood=happiness(l,p)!;
  expect(mood.request).toBe(true);
  expect(happiness({...l,fixtures:l.fixtures.slice(0,3)},p)?.request).toBe(false);
  expect(happiness(l,{...p,availableAfter:'2027-04-06'})?.request).toBe(false);
  const off={...l,season:2028,fixtures:[]};
  expect(agentTerms(off,{...p,mood}).ask).toBeGreaterThan(agentTerms(off,{...p,mood:{...mood,score:85}}).ask);
});

it('keeps near-neutral salary sentiment identical through JSON saves',()=>{
  const l=newLeague();
  const p={...Object.values(l.players).find(p=>p.contract)!,role:'BAT' as const,bat:85};
  p.contract={...p.contract!,salary:925};
  const mood=happiness(l,p)!;
  expect(mood.pay).toBe(0);
  expect(JSON.parse(JSON.stringify(mood))).toStrictEqual(mood);
});
