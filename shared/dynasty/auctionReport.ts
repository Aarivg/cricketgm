import { RECALL_SET, reserveAfterBuying } from '../engine.ts';
import type { AuctionState } from '../types.ts';
import { overall } from './lineup.ts';
import { recentImpact } from './auctionMarket.ts';
import { IDEAL, squadOf } from './owners.ts';
import type { League } from './types.ts';

export const reasons = {
  full:'All squads full',
  quota:'No overseas slots in open squads',
  funds:'No club could afford the base and minimum squad reserve',
  depth:'Every eligible club had its target depth in this role',
  competition:'Higher-rated imports could fill all open slots',
  late:'No bids for a part-season signing',
  passed:'Eligible clubs passed at base price',
};
export type Unsold = {
  id:string; ovr:number; base:number; reason:keyof typeof reasons; eligible:number; recalled:boolean;
};
type Grade = {team:string;grade:string;spent:number;budget:number;buys:number;needs:number;value:number};
type Deal = {id:string;team:string;ovr:number;price:number;estimate:number};
export interface AuctionReport {
  season:number; unsold:Unsold[]; grades:Grade[]; bargains:Deal[];
}

// A leave-one-out comparison avoids rewarding a club for setting its own
// market price. Restrict comparisons to nearby ratings and prefer peers in
// the same quota and role. Sparse sales carry no estimated gain or loss.
function estimate(l:League,deal:Deal,sales:Deal[]) {
  const p=l.players[deal.id]!;
  const peers=sales.filter(d=>d!==deal && Math.abs(d.ovr-deal.ovr)<=3).map(d=>{
    const q=l.players[d.id]!;
    return {price:d.price, distance:Math.abs(d.ovr-deal.ovr)+Number(q.overseas!==p.overseas)+.5*Number(q.role!==p.role)};
  }).sort((a,b)=>a.distance-b.distance).slice(0,7);
  if (peers.length<3) return deal.price;
  const prices=peers.map(d=>d.price).sort((a,b)=>a-b);
  const median=prices[Math.floor(prices.length/2)]!;
  const recent=recentImpact(p.seasons.find(s=>s.season===l.season-1));
  const fit=(1+.06*recent)*(p.availableAfter ? .8 : 1)*(p.age>=35 ? .92 : 1);
  return Math.round(median*fit);
}

function gradeClub(team:string,budget:number,needs:number,sales:Deal[]):Grade {
  const buys=sales.length;
  const spent=sales.reduce((n,d)=>n+d.price,0);
  const value=sales.reduce((n,d)=>n+d.estimate-d.price,0);
  // Bound the price component and shrink tiny purchases towards neutral.
  const score=60+25*needs/Math.max(1,buys)+Math.max(-30,Math.min(20,50*value/(spent+300)));
  const grade=!buys ? '—' : score>=88 ? 'A' : score>=75 ? 'B' : score>=62 ? 'C' : score>=50 ? 'D' : 'F';
  return {team,grade,spent,budget,buys,needs,value};
}

// Replay the ledger, so each explanation reflects the room at the player's
// final call. A successful recall removes the earlier pass from the report.
export function auctionReport(l:League,s:AuctionState):AuctionReport {
  const clubs=l.auction!.setup.teams.map(t=>({...t,budget:t.purse,needs:0,squad:squadOf(l,t.id)}));
  const sales:Deal[]=[];
  const misses=new Map<string,Unsold>();
  for (const h of s.history) {
    const p=l.players[h.playerId]!;
    if (h.teamId) {
      const club=clubs.find(t=>t.id===h.teamId)!;
      const same=club.squad.filter(q=>q.role===p.role);
      if (same.length<IDEAL[p.role] || same.some(q=>overall(q)+5<=overall(p))) club.needs++;
      sales.push({id:p.id,ovr:overall(p),price:h.price!,team:h.teamId,estimate:0});
      club.squad.push(p);
      club.squadCount++;
      club.overseasCount+=Number(p.overseas);
      club.purse-=h.price!;
      misses.delete(p.id);
      continue;
    }
    const base=s.order[h.lotIndex]!.basePrice;
    const open=clubs.filter(t=>t.squadCount<s.limits.maxSquad);
    const fits=open.filter(t=>!p.overseas || t.overseasCount<s.limits.maxOverseas);
    const able=fits.filter(t=>t.purse-reserveAfterBuying(s.limits,t.squadCount)>=base);
    const slots=able.reduce((n,t)=>n+Math.min(s.limits.maxSquad-t.squadCount,s.limits.maxOverseas-t.overseasCount),0);
    const crowded=p.overseas && slots>0 && s.order.slice(h.lotIndex+1)
      .filter(o=>o.overseas && (o.setId===RECALL_SET)===(h.setId===RECALL_SET) && overall(l.players[o.playerId]!)>overall(p)).length>=slots;
    const reason=!open.length ? 'full' : !fits.length ? 'quota' : !able.length ? 'funds'
      : crowded ? 'competition'
      : able.every(t=>t.squad.filter(q=>q.role===p.role).length>=IDEAL[p.role]) ? 'depth'
      : p.availableAfter ? 'late' : 'passed';
    misses.set(p.id,{id:p.id,ovr:overall(p),base,reason,eligible:able.length,recalled:h.setId===RECALL_SET});
  }
  const unsold=[...misses.values()].sort((a,b)=>b.ovr-a.ovr || b.base-a.base);
  for (const deal of sales) deal.estimate=estimate(l,deal,sales);
  const grades=clubs.map(t=>gradeClub(t.id,t.budget,t.needs,sales.filter(d=>d.team===t.id)));
  const bargains=sales.filter(d=>d.estimate>d.price)
    .sort((a,b)=>(b.estimate-b.price)-(a.estimate-a.price)).slice(0,10);
  return {season:l.season,unsold,grades,bargains};
}
