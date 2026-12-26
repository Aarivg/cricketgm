import { describe, expect, it } from 'vitest';
import { answerMatch, canMatch, createAuction, leadingBid, placeBid, settle } from '../shared/engine.ts';
import { beginOffseason, createLeague, finishAuction, lockDecisions, purseEffect, setDecisions } from '../shared/dynasty/league.ts';
import { DEFAULT_RULES } from '../shared/dynasty/rules.ts';
import { capped } from '../shared/dynasty/market.ts';
import { YOUTH, LAST_INTAKE } from '../shared/dynasty/newcomers.ts';
import { openLiveAuction, openSave } from '../shared/dynasty/save.ts';
import { forecasts, projectedNRR, legends } from '../shared/dynasty/analytics.ts';
import { squadOf } from '../shared/dynasty/owners.ts';
import { agentTerms, tradeList, windowPlayers } from '../shared/dynasty/career.ts';
import { adoptIplFormat, offerContract, retainOffer, sellerPrice } from '../shared/dynasty/management.ts';
import { lineupProblems } from '../shared/dynasty/lineup.ts';
import { openAuction, playSeason, playTo, runAuction } from './dynasty-helpers.ts';

const start = () => createLeague({id:'real',name:'Test',seed:'legacy',userTeam:'MI',
  rules:{...DEFAULT_RULES,ipl:true,expansion:{...DEFAULT_RULES.expansion,waves:[]}}});

describe('IPL franchise career',()=>{
  const l = start();
  const season = finishAuction(l,runAuction(l));
  const recap = playSeason(season);
  const off = beginOffseason(recap);
  const squad = squadOf(off,off.userTeam);
  const caps = squad.filter(capped).map(p=>p.id);
  const uncaps = squad.filter(p=>!capped(p)).map(p=>p.id);
  it('opens the fifth starting place only in 2028 and migrates previous saves',()=>{
    expect(l.rules.lineup.maxOverseas).toBe(4);
    expect(off.rules.lineup.maxOverseas).toBe(5);
    expect(off.rules.squad.maxOverseas).toBe(8);
    const xi = squad.slice(0,11).map((p,i)=>({...p,overseas:i<5}));
    const issues = (rules:typeof off.rules)=>lineupProblems(xi.map(p=>p.id),xi,rules,null).filter(x=>x.includes('overseas'));
    expect(issues(l.rules)).toHaveLength(1);
    expect(issues(off.rules)).toHaveLength(0);
    const old = openSave({...off,schema:7,rules:{...off.rules,finalSeason:2035,lineup:l.rules.lineup}});
    expect(old.ok && old.league.rules.finalSeason).toBe(LAST_INTAKE);
    expect(old.ok && old.league.rules.lineup.maxOverseas).toBe(5);
    expect(old.ok && adoptIplFormat(old.league).rules.ipl).toBe(true);
  });
  it('uses accepted salaries on either side of the slab in the preview, purse and contract',()=>{
    const p = squad.filter(capped).find(p => agentTerms(off,p).ask < 1800)!;
    const chosen = setDecisions(off,{retain:[p.id],release:[]});
    const before = purseEffect(chosen,'MI',chosen.decisions);
    expect(before.debit).toBe(1800);
    for (const salary of [agentTerms(off,p).ask,1950]) {
      const offer = retainOffer(chosen,p.id,salary);
      const saved = openSave(offer);
      if (!saved.ok) throw Error(saved.message);
      const preview = purseEffect(saved.league,'MI',chosen.decisions);
      expect(preview.debit).toBe(salary);
      const locked = lockDecisions(saved.league);
      expect(locked.players[p.id]!.contract!.salary).toBe(salary);
      expect(locked.teams.MI!.purse).toBe(before.cap-salary);
      expect(locked.auction!.setup.teams.find(t=>t.id==='MI')!.purse).toBe(before.cap-salary);
      expect(locked.transactions.find(t=>t.season===off.season && t.type==='retained' && t.playerId===p.id)?.amount).toBe(salary);
    }
  });
  it('refunds the old slab overcharge once, including a live auction and a finished auction',()=>{
    const p = squad.filter(capped).find(p => agentTerms(off,p).ask < 1800)!;
    const salary = agentTerms(off,p).ask;
    const agreed = retainOffer(setDecisions(off,{retain:[p.id],release:[]}),p.id,salary);
    const old = lockDecisions(agreed);
    const correct = old.teams.MI!.purse;
    const refund = 1800 - salary;
    old.teams.MI!.purse -= refund;
    old.auction!.setup.teams.find(t=>t.id==='MI')!.purse -= refund;
    const live = openAuction(old);
    const load = (raw: typeof old) => {
      const read = openSave(raw);
      if (!read.ok) throw Error(read.message);
      return read.league;
    };
    const repaired = load(old);
    expect(repaired.teams.MI!.purse).toBe(correct);
    expect(load(repaired).teams.MI!.purse).toBe(correct);
    expect(openLiveAuction(repaired,live)?.teams.MI!.purse).toBe(correct);
    live.teams.MI!.purse--;
    expect(openLiveAuction(repaired,live)).toBeNull();
    const season = finishAuction(old,runAuction(old));
    const fixed = load(season);
    expect(fixed.teams.MI!.purse).toBe(season.teams.MI!.purse + refund);
    expect(load(fixed).teams.MI!.purse).toBe(fixed.teams.MI!.purse);
  },30000);
  it('charges capped and uncapped slabs separately and reserves the remaining RTM categories',()=>{
    const retain=[...caps.slice(0,4),...uncaps.slice(0,2)];
    const chosen = setDecisions(off,{retain,release:[]});
    expect(purseEffect(chosen,'MI',chosen.decisions).debit).toBe(6900);
    expect(purseEffect(off,'MI',{retain:caps.slice(0,6),release:[]}).problems.length).toBeGreaterThan(0);
    const p = off.players[retain[0]!]!;
    const agreed = retainOffer(chosen,p.id,agentTerms(off,p).ask);
    expect(lockDecisions(agreed).players[p.id]!.contract!.salary).toBe(agentTerms(off,p).ask);
    const plan = lockDecisions(setDecisions(off,{retain:uncaps.slice(0,2),release:[]}));
    const options = plan.auction!.setup.rights!;
    expect(options.cards.MI).toBe(4);
    expect(Object.values(options.options).filter(x=>x.teamId==='MI').every(x=>x.capped)).toBe(true);
    expect(openSave(plan).ok).toBe(true);
  });
  it('allows eight total slots in any mix after 2028 across retentions and RTMs',()=>{
    const later = {...off,season:2031};

    const keep = (retain:string[]) => setDecisions(later,{retain,release:[]});
    expect(caps.length).toBeGreaterThanOrEqual(8);
    const eight=keep(caps.slice(0,8));
    const effect=purseEffect(eight,'MI',eight.decisions);
    expect(effect.problems).toEqual([]);
    expect(effect.kept.map(x=>x.cost)).toEqual([1800,1400,1100,1800,1400,1100,1800,1400]);
    expect(lockDecisions(eight).auction!.setup.rights!.cards.MI).toBe(0);
    const mixed=keep([...caps.slice(0,6),...uncaps.slice(0,2)]);
    expect(lockDecisions(mixed).auction!.setup.rights!.cards.MI).toBe(0);
    expect(()=>lockDecisions(keep([...caps.slice(0,8),uncaps[0]!]))).toThrow(/8 players/);
    const six=lockDecisions(keep(caps.slice(0,6)));
    const rights=six.auction!.setup.rights!;
    expect(rights.cards.MI).toBe(2);
    const legacy=structuredClone(six);
    legacy.agedFor=legacy.season;
    legacy.rules.lineup.maxOverseas=6;
    legacy.auction!.setup.rights!.cards.MI=4;
    const live=openAuction(legacy);
    const migrated=openSave(legacy);
    if(!migrated.ok)throw Error(migrated.message);
    expect(migrated.league.auction!.setup.rights!.cards.MI).toBe(2);
    expect(openLiveAuction(migrated.league,live)?.rights?.cards.MI).toBe(2);
    expect(Object.values(rights.options).filter(x=>x.teamId==='MI').every(x=>x.quota===undefined)).toBe(true);
    expect(Object.values(rights.options).some(x=>x.teamId==='MI')).toBe(true);
    const domestic=Object.values(later.players).filter(p=>!capped(p) && !p.overseas && !p.retired).slice(0,10);
    expect(domestic).toHaveLength(10);
    const pool=structuredClone(later);
    for(const p of domestic) pool.players[p.id]!.contract={...squad[0]!.contract!,teamId:'MI'};
    const uncapped=purseEffect(pool,'MI',{retain:domestic.slice(0,8).map(p=>p.id),release:[]});
    expect(uncapped.problems).toEqual([]);
    expect(uncapped.debit).toBe(3200);
  });
  it('reconciles legal deliveries, extras, wickets and catches and preserves the archive',()=>{
    let catches=0;
    for (const p of Object.values(recap.players)) for (const s of p.seasons) {
      catches+=s.catches!;
      const bat=s.splits!['Bat · Total']??[0,0,0], bowl=s.splits!['Bowl · Total']??[0,0,0];
      expect(bat.slice(0,3)).toEqual([s.balls,s.runs,s.outs]);
      expect(bowl.slice(0,3)).toEqual([s.bowlBalls,s.conceded,s.wkts]);
    }
    expect(catches).toBe(recap.fixtures.flatMap(f=>f.result!.innings.flatMap(i=>i.bat.filter(b=>b.how==='caught'))).length);
    expect(recap.history[0]!.games).toHaveLength(74);
    expect(legends(recap)).toHaveLength(11);
    expect(forecasts(season).reduce((n,t)=>n+t.title,0)).toBeCloseTo(100);
    expect(projectedNRR(forecasts(season)[0]!,180,160,120)).toBeCloseTo(1);
    expect(openSave(JSON.parse(JSON.stringify(recap))).ok).toBe(true);
  });
  it('remembers a live negotiation and only charges the final winner',()=>{
    const league=lockDecisions(off), s=openAuction(league);
    const entry=Object.entries(s.rights!.options).find(([,o])=>o.teamId==='MI')!;
    const index=s.order.findIndex(o=>o.playerId===entry[0]);
    const lot={...s.lot!,...s.order[index]!,index};
    const bid=placeBid({...s,lot},{teamId:'DC',amount:lot.basePrice,requestId:'1',lotId:lot.id},1).state;
    const pending=settle(bid,lot.deadline,['MI']);
    expect(pending.rtm).toBe('offer');
    const confirmed=answerMatch(pending,lot.deadline,true,()=>1000);
    expect(confirmed.rtm).toBe('confirm');
    const live=openLiveAuction(league,JSON.parse(JSON.stringify(confirmed)))!;
    const price=leadingBid(live.lot!)!.amount;
    expect(price).toBeGreaterThan(lot.basePrice);
    const matched=answerMatch(live,lot.deadline,true);
    expect(matched.teams.MI!.purse).toBe(s.teams.MI!.purse-price);
    expect(matched.teams.DC!.purse).toBe(s.teams.DC!.purse);
    expect(openLiveAuction(league,matched)).toBeTruthy();
    const declined=answerMatch(live,lot.deadline,false);
    expect(declined.teams.DC!.purse).toBe(s.teams.DC!.purse-price);
    expect(declined.rights!.cards.MI).toBe(s.rights!.cards.MI);
  });
  it('locks swaps atomically with agent consent, seller counter and a deadline',()=>{
    const mini=beginOffseason(playTo(2028,start()));
    const target=windowPlayers(mini).find(p=>p.contract && !p.overseas)!;
    const give=tradeList(mini,'MI').filter(p=>!p.overseas).slice(0,1).map(p=>p.id);
    const ask=agentTerms(mini,target).ask;
    expect(()=>offerContract(mini,target.id,ask,[],0)).toThrow(/counter/);
    expect(give).toHaveLength(1);
    const signed=offerContract(mini,target.id,ask,give);
    expect(signed.career.budget).toBe(mini.career.budget-sellerPrice(mini,target,give));
    expect(signed.players[give[0]!]!.contract!.teamId).toBe(target.contract!.teamId);
    expect(signed.players[target.id]!.contract!.teamId).toBe('MI');
    expect(()=>offerContract(lockDecisions(signed),target.id,ask)).toThrow();
  },30000);
  it('uses the entire published youth cohort once, then closes the career',()=>{
    const end=playTo(LAST_INTAKE,start(), x=>{
      if(x.phase==='auction' && x.season>2027) {
        const incoming=x.auction!.setup.order.filter(o=>o.playerId.startsWith('youth-') && x.players[o.playerId]!.joined===x.season);
        expect(incoming.length).toBeGreaterThan(0);
        expect(incoming.every(o=>x.players[o.playerId]!.domestic?.length)).toBe(true);
      }
    });
    expect(YOUTH).toHaveLength(162);
    for (const p of YOUTH) expect(end.players[p.id]!.name).toBe(p.name);
    expect(Object.values(end.players).some(p=>p.origin==='prospect')).toBe(false);
    expect(()=>beginOffseason(end)).toThrow(/last season/);
  },240_000);
});

it('lets the high bidder price out an RTM and prevents an extra uncapped match',()=>{
  const s=createAuction({seed:'rtm',now:0,pace:'standard',breaks:false},{
    datasetId:'rtm',teams:['MI','DC'].map(id=>({id,purse:600,squadCount:0,overseasCount:0})),
    limits:{maxSquad:25,maxOverseas:8,minSquad:0,minFillCost:0},
    order:['a','b'].map(playerId=>({playerId,basePrice:100,overseas:false,setId:'A'})),
    rights:{cards:{MI:2},options:Object.fromEntries(['a','b'].map(id=>[id,{teamId:'MI',limit:200,capped:false,quota:1}]))},
  });
  const bid=placeBid(s,{teamId:'DC',amount:100,lotId:s.lot!.id,requestId:'a'},1).state;
  const pending=settle(bid,bid.lot!.deadline,['DC']);
  expect(pending.rtm).toBe('raise');
  expect(answerMatch(pending,99999,300).teams.DC!.purse).toBe(300);
  expect(canMatch(answerMatch(pending,99999,150),'b')).toBe(false);
});
