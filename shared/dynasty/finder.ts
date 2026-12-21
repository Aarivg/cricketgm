import { nextFixture } from './league.ts';
import { overall,isAvailable } from './lineup.ts';
import { squadOf,IDEAL } from './owners.ts';
import { tradeValue,reviewTrade,tradeOpen,moved } from './trades.ts';
import type { League,DPlayer,TradeOffer } from './types.ts';

export type Priority='Fit'|'Youth'|'Save salary'|'Cash';
export function findPackages(l:League,give:string[],priority:Priority,role=''){
  const date=nextFixture(l)?.date;
  const canMove=(p:DPlayer)=>!!date && !moved(l,p.id) && isAvailable(p,date);
  if(!date || !tradeOpen(l,l.userTeam) || !give.length || give.length>2 ||
    give.some(id=>l.players[id]?.contract?.teamId!==l.userTeam||!canMove(l.players[id]!))) return [];
  const ours=squadOf(l,l.userTeam).filter(p=>!give.includes(p.id));
  const outgoing=give.map(id=>l.players[id]!);
  const wages=(ps:DPlayer[])=>ps.reduce((sum,p)=>sum+p.contract!.salary,0);
  const value=(ps:DPlayer[])=>ps.reduce((sum,p)=>sum+tradeValue(l,p),0);
  const total=value(outgoing);
  const need=(p:DPlayer)=>ours.filter(q=>q.role===p.role).length<IDEAL[p.role];
  return Object.keys(l.teams).flatMap(partner=>{
    if(partner===l.userTeam || !tradeOpen(l,partner))return [];
    const pool=squadOf(l,partner).filter(canMove);
    const combos=pool.flatMap((p,i)=>[[p],...pool.slice(i+1).map(q=>[p,q])]);
    // Rank plausible packages cheaply before doing both legal XI checks.
    const ranked=combos.filter(group=>!role||group.some(p=>p.role===role)).flatMap(group=>{
      const saving=wages(outgoing)-wages(group);
      if(saving < -l.teams[l.userTeam]!.purse || saving>l.teams[partner]!.purse) return [];
      if(priority==='Youth'&&!group.some(p=>p.age<=25) || priority==='Save salary'&&saving<=0) return [];
      const diff=value(group)-total;
      const quality=group.reduce((n,p)=>n+Math.max(0,overall(p)-65)+(need(p)?4:0)+
        (priority==='Youth'? Math.max(0,27-p.age)*2:0)+(p.contract!.until>l.season?2:0),0);
      return [{group,saving,rank:quality-Math.abs(diff)/55+(priority==='Save salary'?saving/28:0)}];
    }).sort((a,b)=>b.rank-a.rank);
    const options=priority==='Cash' ? [{group:[],saving:wages(outgoing),rank:0}] : ranked;
    const found:{offer:TradeOffer;saving:number;score:number;reason:string}[]=[];
    for(const {group,saving,rank} of options){
      const draft={partner,give,get:group.map(p=>p.id),cash:0};
      const evaluation=reviewTrade(l,draft);
      if(!evaluation.ok) continue;
      const offer={...draft,cash:evaluation.counter};
      if(reviewTrade(l,offer).issue) continue;
      const fit=group.find(need);
      const reason=priority==='Cash'?'Cash sale':fit?'Adds depth at '+fit.role:group.some(p=>p.age<=25)?'Young return':'Veteran cover';
      found.push({offer,saving,score:rank-offer.cash/50,reason});
      if(found.length>=3) break;
    }
    return found.sort((a,b)=>b.score-a.score).slice(0,1);
  }).sort((a,b)=>b.score-a.score);
}
