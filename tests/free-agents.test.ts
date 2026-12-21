import { expect, it } from 'vitest';
import { finishAuction, playMatch, nextUserFixture } from '../shared/dynasty/league.ts';
import { freeAgentMarket, signFreeAgent } from '../shared/dynasty/freeAgents.ts';
import { moved } from '../shared/dynasty/trades.ts';
import { makeExport, readExport } from '../shared/dynasty/save.ts';
import { leagueProblems, newLeague, runAuction } from './dynasty-helpers.ts';

const start=newLeague('a','DC');
let l=finishAuction(start,runAuction(start));
for(let i=0;i<15;i++) l=playMatch(l);
const market=freeAgentMarket(l);
const p=Object.values(l.players).find(p=>!market.quote(p).issue)!;

it('charges the remaining-season contract once and saves the signing without changing results',()=>{
  expect(p).toBeDefined();
  const {salary}=market.quote(p);
  expect(salary).toBeGreaterThan(0);
  const signed=signFreeAgent(l,p.id,salary);
  expect(signed.players[p.id]!.contract).toMatchObject({salary,teamId:'DC',until:l.season,via:'free-agent'});
  expect(signed.teams.DC!.purse).toBe(market.purse-salary);
  expect(signed.fixtures).toEqual(l.fixtures);
  expect(moved(signed,p.id)).toBe(true);
  expect(()=>signFreeAgent(signed,p.id,salary)).toThrow();
  expect(leagueProblems(signed)).toEqual([]);
  const restored=readExport(makeExport(signed,null,'2027-05-01'));
  expect(restored.ok && restored.league.players[p.id]!.contract).toEqual(signed.players[p.id]!.contract);
});

it('rejects stale prices, unavailable players, legacy prospects and illegal squads',()=>{
  expect(()=>signFreeAgent(l,p.id,0)).toThrow(/price/);
  expect(freeAgentMarket({...l,phase:'playoffs'}).quote(p).issue).toMatch(/closed/);
  expect(market.quote({...p,availableAfter:nextUserFixture(l)!.date}).issue).toBeTruthy();
  expect(market.quote({...p,origin:'prospect'}).issue).toBeTruthy();
  const capped=freeAgentMarket({...l,teams:{...l.teams,DC:{...l.teams.DC!,purse:0}}});
  expect(capped.quote(p).issue).toMatch(/budget/);
  const rules={...l.rules,squad:{...l.rules.squad,maxOverseas:0}};
  expect(freeAgentMarket({...l,rules}).quote({...p,overseas:true}).issue).toMatch(/Overseas/);
  expect(freeAgentMarket({...l,rules:{...rules,squad:{...rules.squad,max:0}}}).quote(p).issue).toMatch(/full/);
});
