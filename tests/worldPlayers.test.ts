import { nominate } from '../shared/dynasty/management.ts';
import { createLeague,finishAuction,prepareOpening } from '../shared/dynasty/league.ts';
import { DEFAULT_RULES } from '../shared/dynasty/rules.ts';
import { capped } from '../shared/dynasty/market.ts';
import { openSave } from '../shared/dynasty/save.ts';
import { playSeason,runAuction,toAuction } from './dynasty-helpers.ts';
import { expect,it } from 'vitest';
import { openingOrder,openingPlayers } from '../shared/dynasty/source.ts';
import { NEWCOMERS,INDIAN_ADDITIONS,YOUTH,LAST_INTAKE } from '../shared/dynasty/newcomers.ts';
import { domesticPool,WORLD_PLAYERS,worldIntake,worldSource } from '../shared/dynasty/worldPlayers.ts';

it('adds real players outside all four existing player lists',()=>{
  const older=[...openingPlayers(),...NEWCOMERS.players,...INDIAN_ADDITIONS.players,...YOUTH];
  const key=(s:string)=>s.normalize('NFKD').toLowerCase().replace(/[^a-z]/g,'');
  const names=new Set(older.map(p=>key(p.name)));
  const ids=new Set(older.map(p=>p.id));
  expect(WORLD_PLAYERS).toHaveLength(170);
  expect(new Set(WORLD_PLAYERS.map(p=>p.country)).size).toBe(22);
  for (const p of WORLD_PLAYERS) {
    expect(names.has(key(p.name)),p.name).toBe(false);
    expect(ids.has(p.id)).toBe(false);
    expect(worldSource(p.id)?.url).toMatch(/^https:\/\//);
    names.add(key(p.name));
    ids.add(p.id);
  }
});

it('delivers all cohorts exactly once and never revives retired players',()=>{
  const all=openingPlayers();
  for (let y=2027;y<=LAST_INTAKE;y++) {
    const intake=worldIntake(y,all,'career');
    expect(intake.map(p=>p.id)).toEqual(WORLD_PLAYERS.filter(p=>p.entry===y).map(p=>p.id));
    all.push(...intake.map(p=>({...p,retired:y})));
  }
  expect(worldIntake(LAST_INTAKE+1,all,'career')).toEqual([]);
});

const start=(ipl=true)=>createLeague({id:'world',name:'Pool',seed:'global',userTeam:'DC',rules:{...DEFAULT_RULES,ipl}});
it('interleaves world lots in the IPL preset and preserves opening purses and source lots',()=>{
  const l=start(),original=start(false);
  const {order,teams}=l.auction!.setup;
  expect(original.auction!.setup.order).toHaveLength(296);
  expect(teams).toEqual(original.auction!.setup.teams);
  expect(new Set(order.map(o=>o.playerId)).size).toBe(359);
  expect(order.filter(o=>!worldSource(o.playerId)).map(o=>o.playerId)).toEqual(openingOrder().order.map(o=>o.playerId));
  expect(capped(l.players['world-travis-head']!)).toBe(true);
  expect(capped(l.players['world-shashwat-rawat']!)).toBe(false);
  expect(prepareOpening(l)).toBe(l);
  expect(openSave(l).ok).toBe(true);
});

it('signs the additions, then introduces the next class without resetting their prices',()=>{
  const l=start(),a=runAuction(l);
  const signed=finishAuction(l,a);
  expect(Object.values(signed.players).some(p=>worldSource(p.id) && p.contract?.via==='auction')).toBe(true);
  const next=toAuction(playSeason(signed));
  const intake=next.auction!.setup.order.filter(o=>o.playerId.startsWith("world-") && next.players[o.playerId]!.joined===2028);
  expect(intake).toHaveLength(39);
  expect(domesticPool.length).toBe(300);
  expect(new Set(domesticPool.map(p=>p.id)).size).toBe(300);
  expect(next.auction!.setup.order.filter(o=>o.playerId.startsWith('sma-'))).toHaveLength(30);
  expect(intake.some(o=>o.basePrice>=75)).toBe(true);
  expect(openSave(next).ok).toBe(true);
});

it('adds missed players before bidding without losing a recall nomination or changing a live save',()=>{
  const legacy=start(false);
  const old=nominate({...legacy,rules:{...legacy.rules,ipl:true}},legacy.auction!.setup.order.at(-1)!.playerId);
  const upgraded=prepareOpening(old);
  expect(upgraded.auction!.setup.order).toHaveLength(359);
  expect(upgraded.auction!.setup.recall![0]).toBe(old.auction!.setup.recall![0]);
  expect(prepareOpening(upgraded)).toBe(upgraded);
  expect(old.auction!.setup.order).toHaveLength(296);
  const missed=worldIntake(2028,Object.values(old.players),old.seed);
  expect(missed.find(p=>p.name==='Travis Head')?.age).toBe(35);
  expect(missed.some(p=>p.age>37)).toBe(false);
});
