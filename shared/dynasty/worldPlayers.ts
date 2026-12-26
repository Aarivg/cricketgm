import { REGISTER_OPENING, registered, normalName } from './register.ts';
import results from '../../data/domestic-results.json' with { type:'json' };
import { z } from 'zod';
import raw from '../../data/world-cricketers.v1.json' with { type: 'json' };
import { roll } from '../rng.ts';
import { profileFor } from './profile.ts';
import type { DPlayer } from './types.ts';

const row = z.object({
  id:z.string().regex(/^world-[a-z0-9-]+$/), name:z.string().min(1), country:z.string().min(1),
  role:z.enum(['BAT','WK','AR','PACE','SPIN']), style:z.enum(['pace','spin']).optional(),
  born:z.number().int(), entry:z.number().int().min(2027), ovr:z.number().int().min(1).max(95),
  source:z.enum(['worldCup','bangladesh','smat','u19']),
}).refine(p=>(p.role==='AR')===(p.style!==undefined) && p.entry-p.born>=18);

export const WORLD_PLAYERS = z.array(row).parse(raw.players);
// Scorecard aggregates from Cricsheet's Syed Mushtaq Ali Trophy archive.
// Roles and ages are estimates. A short cameo receives little weight.
// Preserve 30 slots per year. Strong state records advance through the queue.
const order=results.map((p,i)=>{
 const rate=(p.runs+18*p.wickets+100)/(p.games+6);
 return {p,priority:i+(p.games<4?25:rate>=26&&p.games>=10?-25:0)};
}).sort((a,b)=>a.priority-b.priority);
export const domesticPool=order.map(({p},i)=>{
  const rate=(p.runs+18*p.wickets+100)/(p.games+6);
  const entry=2028+Math.floor(i/30);
  const role=row.shape.role.parse(p.role);
  const born=2026-(p.games>=20?30:p.games>=10?26:21)-Math.floor(roll(p.id)*4);
  return {id:'sma-'+p.id,name:p.name,country:'India',entry,born,role,
    style:role==='AR' ? (roll(p.id+'spin')>.5?'spin':'pace') as 'spin'|'pace' : undefined,
    ovr:Math.min(75,Math.round(55+rate*.5+roll(p.id+'skill')*5)),source:'smat' as const};
});
const byId = new Map(WORLD_PLAYERS.map(p=>[p.id,p]));
export const WORLD_OPENING = REGISTER_OPENING + WORLD_PLAYERS.filter(p=>p.entry===2027).length;
export function worldSource(id:string) {
  const record=registered.get(id);
  if(record)return {name:'Cricsheet · '+record.event+' · match '+record.match,url:'https://cricsheet.org/downloads/'};
  if(id.startsWith('sma-'))return {name:'Cricsheet · Syed Mushtaq Ali Trophy',url:'https://cricsheet.org/downloads/'};
  const p=byId.get(id);
  return p && raw.sources[p.source];
}
export const worldYouth = (id:string)=>byId.get(id)?.source==='u19';
export const worldInternational = (id:string)=>{
  if (registered.has(id)) return registered.get(id)!.capped;
  const source=byId.get(id)?.source;
  return source==='worldCup' || source==='bangladesh';
};

type Intake = Omit<typeof WORLD_PLAYERS[number],'source'> & {source:typeof WORLD_PLAYERS[number]['source']|'scorecard'};

// Existing saves pick up missed cohorts at the next intake. Don't introduce
// older players long after their intended career, or reintroduce retired IDs.
export function worldIntake(season:number,known:readonly DPlayer[],seed:string,pool:readonly Intake[]=WORLD_PLAYERS):DPlayer[] {
  const ids=new Set(known.map(p=>p.id));
  const names=new Set(known.map(p=>normalName(p.name)));
  return pool.filter(p=>p.entry<=season && !ids.has(p.id) && !names.has(normalName(p.name))
    && (season===p.entry || season-p.born<=37)).map(p=>{
    const age=season-p.born;
    const draw=(tag:string)=>roll(seed+'|'+p.id+'|'+tag);
    const level=p.ovr-Math.max(0,age-Math.max(32,p.entry-p.born))*2;
    const bowler=p.role==='PACE' || p.role==='SPIN';
    // Match the role-weighted overall rating while keeping all-rounders distinct.
    const tilt=p.role==='AR' ? Math.round(10*draw('balance'))-5 : 0;
    const bat=bowler ? Math.round(12+22*draw('bat')) : p.role==='AR' ? level-4+tilt : level;
    const bowl=bowler ? level : p.role==='AR' ? level-4-tilt : 0;
    const bowlStyle=p.role==='SPIN' ? 'spin' : p.role==='PACE' ? 'pace' : p.style??null;
    const potential=Math.min(95,Math.max(bat,bowl)+Math.round(Math.max(0,28-age)*(.8+draw('potential'))));
    return {
      id:p.id, name:p.name, country:p.country || null, overseas:p.country!=='India', role:p.role, age, bat, bowl, bowlStyle,
      potential, profile:profileFor({id:p.id,age,bat,bowl},seed), origin:'newcomer', ratingBasis:'game-estimate',
      joined:season, sourcedRole:null, international:[], availableAfter:null, contract:null, retired:null,
      basePrice:level>=80 ? 200 : level>=76 ? 150 : level>=73 ? 100 : level>=70 ? 75 : level>=67 ? 50 : 30,
      form:0, unsigned:0, injury:null, ratings:[], progress:[], seasons:[],
    };
  });
}

/** Trade entry years between comparable players once. Keep annual role and domestic quotas intact. */
export function careerPool(pool: typeof WORLD_PLAYERS, seed: string, start: number) {
  const shuffled = pool.map(p => ({...p}));
  const priority = (p: typeof pool[number]) => roll(seed + '|registration|' + p.id);
  const used = new Set<string>();
  const years = [...new Set(pool.map(p=>p.entry))].filter(y=>y>=start).sort((a,b)=>a-b);
  for (const year of years) {
    const eligible = shuffled.filter(p => !used.has(p.id) && p.ovr < (p.source==='smat' && p.entry===2027 ? 71 : 80))
      .sort((a,b)=>priority(a)-priority(b));
    const earlier = eligible.filter(p=>p.entry===year && year+1-p.born<=37);
    const later = eligible.filter(p=>p.entry===year+1 && year-p.born>=18);
    let remaining = Math.ceil(earlier.length * 0.32);
    for (const a of earlier) {
      const b = later.find(p=>!used.has(p.id) && p.role===a.role &&
        (p.country==='India')===(a.country==='India') && Math.abs(p.ovr-a.ovr)<=5);
      if (!b) continue;
      a.entry++;
      b.entry--;
      used.add(a.id);
      used.add(b.id);
      if (!--remaining) break;
    }
  }
  return shuffled;
}
