import { openSave } from '../shared/dynasty/save.ts';
import { auctionReport } from '../shared/dynasty/auctionReport.ts';
import { createLeague, finishAuction } from '../shared/dynasty/league.ts';
import { overall } from '../shared/dynasty/lineup.ts';
import { DEFAULT_RULES } from '../shared/dynasty/rules.ts';
import { leagueProblems, runAuction } from './dynasty-helpers.ts';
import { expect, it } from 'vitest';
import { recentImpact, scarcityPremium, upgrade } from '../shared/dynasty/auctionMarket.ts';
import type { SeasonStats } from '../shared/dynasty/types.ts';

it('rewards sustained run scoring, wickets and scarce roles without chasing one cameo',()=>{
  const cameo = {runs:20,balls:10,outs:0,bowlBalls:0,conceded:0,wkts:0} as SeasonStats;
  expect(recentImpact()).toBe(0);
  expect(recentImpact(cameo)).toBeLessThan(recentImpact({...cameo,runs:400,balls:200,outs:8}));
  expect(recentImpact({...cameo,bowlBalls:200,conceded:250,wkts:16})).toBeGreaterThan(recentImpact(cameo));
  expect(scarcityPremium(5,1)).toBeGreaterThan(scarcityPremium(5,6));
});

it('distinguishes a new starter from a meaningful upgrade to cover',()=>{
  const role = [84,77,69];
  expect(upgrade(79,role,2,5)).toBe('starter');
  expect(upgrade(75,role,2,5)).toBe('depth');
  expect(upgrade(73,role,2,5)).toBeNull();
});

const league = () => createLeague({id:'test',name:'Test',seed:'review0',userTeam:'DC',rules:{...DEFAULT_RULES,ipl:true}});
it('keeps a competitive opening market within real squad, quota and purse constraints',()=>{
  const l=league(), a=runAuction(l);
  const clubs=Object.values(a.teams);
  const purse=l.auction!.setup.teams.reduce((n,t)=>n+t.purse,0);
  const spent=a.history.reduce((n,h)=>n+(h.price??0),0);
  expect(spent/purse).toBeGreaterThan(.85);
  expect(clubs.reduce((n,t)=>n+t.purse,spent)).toBe(purse);
  const sold=a.history.filter(h=>h.teamId);
  const premium = sold.filter(h => h.price! > 2150);
  expect(premium.length).toBeGreaterThan(0);
  expect(premium.every(h => h.bidCount > 1 && overall(l.players[h.playerId]!) >= 80)).toBe(true);
  const top=sold.filter(h=>overall(l.players[h.playerId]!)>=75);
  expect(top.filter(h=>h.bidCount>1 && h.price!>100).length/top.length).toBeGreaterThan(.85);
  expect(clubs.every(t=>t.overseasCount<=8 && t.purse>=0 && t.squadCount<=25)).toBe(true);
  expect(leagueProblems(finishAuction(l,a))).toEqual([]);
});

it('explains final passes once, omitting players sold on recall',()=>{
  const l=league(), a=runAuction(l);
  const report=auctionReport(l,a);
  const sold=new Set(a.history.filter(h=>h.teamId).map(h=>h.playerId));
  expect(report.unsold.length+sold.size).toBe(l.auction!.setup.order.length);
  expect(report.unsold.every(r=>!sold.has(r.id))).toBe(true);
  expect(report.unsold.some(r=>r.reason==='competition' && r.eligible>0)).toBe(true);
  const closed={...l,auction:{...l.auction!,setup:{...l.auction!.setup,
    teams:l.auction!.setup.teams.map(t=>({...t,overseasCount:a.limits.maxOverseas}))}}};
  const pass=a.history.find(h=>!h.teamId && l.players[h.playerId]!.overseas)!;
  const quota=auctionReport(closed,{...a,history:[pass]});
  expect(quota.unsold[0]).toMatchObject({reason:'quota',eligible:0});
});

it('preserves club grades, bargains and unsold calls through a career save',()=>{
  const l=league(), a=runAuction(l);
  const report=auctionReport(l,a);
  const loaded=openSave(finishAuction(l,a));
  if (!loaded.ok) throw Error(loaded.message);
  expect(loaded.league.auctionReports).toEqual([report]);
  expect(report.grades).toHaveLength(Object.keys(a.teams).length);
  for (const t of report.grades) expect(t.budget-t.spent).toBe(a.teams[t.team]!.purse);
  const savings=report.bargains.map(d=>d.estimate-d.price);
  expect(savings).toHaveLength(10);
  expect(Math.min(...savings)).toBeGreaterThan(0);
  expect(savings).toEqual([...savings].sort((a,b)=>b-a));
});

it('spends large mega-auction purses on a limited pool while preserving roster reserves', () => {
  const l = league();
  l.season = 2037;
  const plan = l.auction!;
  plan.kind = 'mega';
  // Stress the opening pool with empty squads and the later ₹180 Cr purse.
  for (const p of Object.values(l.players)) p.contract = null;
  for (const team of plan.setup.teams) {
    team.purse = l.teams[team.id]!.purse = 18000;
    team.squadCount = team.overseasCount = 0;
  }
  const a = runAuction(l,[l.userTeam]);
  const clubs = Object.values(a.teams).filter(t => t.id !== l.userTeam);
  expect(clubs.reduce((sum,t) => sum + t.purse,0)).toBeLessThan(18000 * clubs.length * .1);
  for (const team of clubs) {
    expect(team.purse).toBeLessThan(5000);
    expect(team.purse).toBeGreaterThanOrEqual(Math.max(0,a.limits.minSquad-team.squadCount)*a.limits.minFillCost);
    expect(team.purse + team.bought.reduce((sum,b) => sum+b.price,0)).toBe(18000);
  }
  expect(a.teams[l.userTeam]!.purse).toBe(18000);
}, 30000);
