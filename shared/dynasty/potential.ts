import { bonus as staffing } from './staff.ts';
import { roll } from '../rng.ts';
import { hash, mulberry32 } from '../rng.ts';
import { agingRate, attributes } from './development.ts';
import { overall } from './lineup.ts';
import type { League, DPlayer } from './types.ts';

type Projection = { pot:number; low:number; median:number; high:number; years:number };
const forecasts = new WeakMap<League,Map<DPlayer,Projection>>();

// Estimate peak OVR from observable evidence. No peeking at the player's true talent,
// private development path or the random draws the match engine will use.
export function projection(l:League,p:DPlayer):Projection {
  let cache=forecasts.get(l);
  if (!cache) forecasts.set(l,cache=new Map());
  const prior=cache.get(p);
  if (prior) return prior;
  const start=overall(p);
  const years=p.retired ? 0 : Math.max(0,Math.min(6,l.rules.finalSeason-l.developed));
  const random=mulberry32(hash(l.seed+'|scout|'+p.id+'|'+l.season));
  const sample=p.seasons.slice(-2);
  const games=sample.reduce((n,s)=>n+s.m,0);
  const workload=sample.reduce((n,s)=>n+Math.max(s.balls/16,s.bowlBalls/19),0);
  const usage=Math.min(1,(workload+games*.25+5)/(Math.max(1,sample.length)*12+6));
  const recent=p.progress.slice(-2);
  const trend=recent.reduce((n,s)=>n+s.to-s.from,0)/Math.max(1,recent.length);
  const academy=p.contract?.teamId===l.userTeam ? l.career.academy : 0;
  const scouting=l.career.scouts.includes(p.id);
  const inside = l.affiliate?.owner === l.userTeam && l.affiliate.moves.some((m) => m.id === p.id);
  const uncertainty = inside
    ? (0.5 - 0.08 * (l.affiliate?.upgrades?.Scouting ?? 0)) * (1 + 1.6 / (1 + games / 6))
    : (scouting ? 0.65 : 1) * (1 + 1.6 / (1 + games / 6));
  const injuryRisk=.03+.025*p.profile.injuries.filter(i=>i.kind==='long').length;
  const dedication=(attributes(p).dedication-70)/50;
  const rates=Array.from({length:years},(_,i)=>{
    const future={...p,age:p.age+i};
    const bat=agingRate(future,'bat',l.seed,l.rules);
    const bowl=agingRate(future,'bowl',l.seed,l.rules);
    return p.role==='AR' ? (bat+bowl)/2 : p.role==='BAT'||p.role==='WK'?bat:bowl;
  });
  const peaks:number[]=[];
  for(let path=0;path<256;path++){
    const talent=(random()+random()-1)*uncertainty+dedication;
    let rating=start,peak=start;
    for(const [i,rate] of rates.entries()){
      const opportunity=Math.max(.1,Math.min(1,usage+(random()-.5)*.9+i*.05));
      const room=Math.min(1.25,Math.max(.2,(94-rating)/16));
      const growth=rate>0 ? rate*room*opportunity : rate;
      const training=p.age+i<=25 ? academy*.55*opportunity : 0;
      const injury=random()<injuryRisk ? 2 : 0;
      rating+=growth+training+talent*.64+trend*.18/(i+1)+(random()+random()-1)*3.8-injury;
      peak=Math.max(peak,Math.min(l.rules.development.maxRating,Math.round(rating)));
      if (p.age+i>=34 && random()<(p.age+i-33)*.09) break;
    }
    peaks.push(peak);
  }
  peaks.sort((a,b)=>a-b);
  const result={pot:peaks[191]!,low:peaks[25]!,median:peaks[127]!,high:peaks[230]!,years};
  cache.set(p,result);
  return result;
}

export function scoutingRange(l:League,p:DPlayer,club=l.userTeam){
 const games=p.seasons.reduce((n,s)=>n+s.m,0);
 const inside = club === l.affiliate?.owner && l.affiliate.moves.some((m) => m.id === p.id);
 const depth =
   inside || p.partner === club
     ? 5
     : club === l.userTeam
       ? (l.career.departments?.Scouting ?? 0) +
         staffing(l, 'Scouting') +
         Number(l.career.scouts.includes(p.id)) * 3
       : roll(l.seed + club) * 3;
 const radius=Math.max(1,Math.round((p.age<24?9:6)/(1+games/16+depth*.45)));
 const estimate=overall(p)+Math.round(radius*(roll(l.seed+club+p.id+l.season)-.5));
 return {low:Math.max(1,estimate-radius),high:Math.min(99,estimate+radius),estimate,confidence:radius<=2?'High':radius<=5?'Medium':'Low'};
}

export function trajectory(l: League, p: DPlayer) {
  const at = (q: DPlayer) =>
    q.progress.map((x) => ({ age: q.age - ((q.retired ?? l.season) - x.season), rating: x.to }));
  const path = at(p),
    peers = Object.values(l.players)
      .filter((q) => q.id !== p.id && q.role === p.role)
      .map((q) => ({ name: q.name, path: at(q) }));
  const closest = peers
    .map((q) => {
      const gaps = path.flatMap((x) =>
        q.path.filter((y) => y.age === x.age).map((y) => Math.abs(x.rating - y.rating)),
      );
      return { ...q, error: gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : Infinity };
    })
    .sort((a, b) => a.error - b.error)
    .find((q) => Number.isFinite(q.error));
  return path.map((x) => {
    const group = peers.flatMap((q) => q.path.filter((y) => y.age === x.age));
    return {
      ...x,
      peer: closest?.name,
      comparison: closest?.path.find((y) => y.age === x.age)?.rating,
      percentile: group.length
        ? Math.round((group.filter((y) => y.rating <= x.rating).length * 100) / group.length)
        : undefined,
    };
  });
}
