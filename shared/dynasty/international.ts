import { roll } from '../rng.ts';
import { overall } from './lineup.ts';
import { attributes, circuitForm } from './development.ts';
import { capped } from './market.ts';
import type { DPlayer, League } from './types.ts';

// Retained rows have no country column in the opening file. Never infer a flag from a name.
const retained: Record<string,string[]> = {
  Australia:['Jack Edwards','Cameron Green','Josh Inglis','Ben Dwarshuis','Cooper Connolly','Marcus Stoinis','Xavier Bartlett','Josh Hazlewood','Tim David','Nathan Ellis','Pat Cummins'],
  'West Indies':['Akeal Hosein','Jason Holder','Rovman Powell','Sunil Narine','Nicholas Pooran','Sherfane Rutherford','Romario Shepherd'],
  'South Africa':['Dewald Brevis','David Miller','Lungisani Ngidi','Tristan Stubbs','Kagiso Rabada','Aiden Markram','Corbin Bosch','Quinton de Kock','Ryan Rickelton','Donovan Ferreira','Lhuan-dre Pretorius','Nandre Burger','Heinrich Klaasen'],
  'New Zealand':['Kyle Jamieson','Glenn Phillips','Finn Allen','Tim Seifert','Mitchell Santner','Jacob Duffy'],
  England:['Jamie Overton','Jos Buttler','Tom Banton','Sam Curran','Will Jacks','Jofra Archer','Jordan Cox','Phil Salt','Brydon Carse'],
  Afghanistan:['Noor Ahmad','Rashid Khan','Azmatullah Omarzai'],
  'Sri Lanka':['Dasun Shanaka','Nuwan Thushara','Eshan Malinga'],
};
const countries = new Map(Object.entries(retained).flatMap(([country,names])=>names.map(name=>[name,country] as const)));
export const nation = (p:DPlayer) => p.country ?? countries.get(p.name);
const inactive = new Set(['Sunil Narine','Nicholas Pooran','Heinrich Klaasen']);
const odiOnly = new Set(['Rohit Sharma','Virat Kohli','Ravindra Jadeja']);

export interface NationalLine {
  matches?:{date:string;opponent:string;event:string;runs:number;wickets:number}[];
  season:number; games:number; runs:number; wickets:number; hundreds:number; captain:boolean; debut:boolean;
  cup:string; cupRuns:number; cupWickets:number;
}
export const worldEvent = (year:number) => year%4===3 ? 'ODI World Cup' : year%2===0 ? 'T20 World Cup' : '';

// Model the players represented in this save, without filling national teams with generated names.
export function internationalSeason(l:League) {
  if (Object.values(l.players).some(p=>p.international?.at(-1)?.season===l.season)) return l.players;
  const players = {...l.players};
  const pools = new Map<string, {p:DPlayer; score:number}[]>();
  const draw = (p:DPlayer,key:string)=>roll([l.seed,l.season,'national',p.id,key].join('|'));
  for (const p of Object.values(players)) {
    const country = nation(p);
    if (!country || p.origin==='prospect' || p.retired || p.nationalEnd || inactive.has(p.name)) continue;
    if (p.age>=34 && (p.age>=40 || draw(p,'retire') < (p.age-33)*.11)) {
      if (capped(p)) players[p.id] = {...p,nationalEnd:l.season};
      continue;
    }
    const stats = p.seasons.find(s=>s.season===l.season);
    const form = stats ? Math.min(8,(stats.runs+22*stats.wkts)/68) : circuitForm(p.domestic??[])*2;
    const score = overall(p) + form + 6*draw(p,'selection');
    if ((score<70 && !(l.national?.year===l.season&&l.national.ids.includes(p.id))) || p.age<16) continue;
    const pool = pools.get(country) ?? [];
    pool.push({p,score});
    pools.set(country,pool);
  }
  for (const pool of pools.values()) {
    const selected=l.national?.year===l.season?l.national:undefined;
const order=(id:string)=>selected?.ids.includes(id)?100:0;
const squad=pool.sort((a,b)=>b.score+order(b.p.id)-a.score-order(a.p.id)).slice(0,15).map(x=>x.p);
    const captain = squad.find(p=>p.id===selected?.captain)??[...squad].sort((a,b)=>attributes(b).leadership-attributes(a).leadership)[0];
    const fixtures=calendar(l,nation(squad[0]!)!);
    const schedule=fixtures.map((f,i)=>{
      const available=squad.filter(q=>f.event!=='T20 World Cup'||!odiOnly.has(q.name));
      const priority=(q:DPlayer)=>Number(q===captain)*100+overall(q)+draw(q,'rotation'+i)*18;
      available.sort((a,b)=>priority(b)-priority(a));
      const keeper=available.find(q=>q.role==='WK');
      const attack=available.filter(q=>q!==keeper&&['AR','PACE','SPIN'].includes(q.role)).slice(0,5);
      const xi=[...new Set([...(keeper?[keeper]:[]),...attack,...available])].slice(0,11);
      let remaining=10;
      return xi.sort((a,b)=>b.bowl-a.bowl).map((q,j)=>{
        const runs=Math.floor((f.event==='ODI World Cup'?145:95)*(q.bat/90)**2*draw(q,'bat'+i)**2.4);
        const wickets=j<6?Math.min(remaining,Math.floor(5.5*(q.bowl/86)**2*draw(q,'bowl'+i)**2)):0;
        remaining-=wickets;
        return {id:q.id,match:{...f,runs,wickets}}
      });
    });
    for (const p of squad) {
      const event = worldEvent(l.season);
      const cup = event==='T20 World Cup' && odiOnly.has(p.name) ? '' : event;
      const matches=schedule.flatMap(xi=>xi.filter(q=>q.id===p.id).map(q=>q.match));
      const games=matches.length;
      if(!games)continue;
      let runs=0, hundreds=0, wickets=0, cupRuns=0, cupWickets=0;
      for(const m of matches){
        runs+=m.runs;wickets+=m.wickets;
        if(m.runs>=100)hundreds++;
        if(m.event===cup){cupRuns+=m.runs;cupWickets+=m.wickets}
      }
      const line = {matches,season:l.season,games,runs,hundreds,wickets,cup,cupRuns,cupWickets,
        captain:p===captain, debut:!capped(p)};
      players[p.id] = {
        ...p,
        potential: Math.min(99, p.potential + Number(p.age <= 25 && (runs + 20 * wickets) / games >= 30)),
        country: nation(p)!,
        international: [...(p.international ?? []), line],
      };
    }
  }
  return players;
}

export function eligibleNation(l: League, country: string) {
  return Object.values(l.players)
    .filter(
      (p) =>
        nation(p) === country &&
        !p.retired &&
        !p.nationalEnd &&
        !inactive.has(p.name) &&
        p.origin !== 'prospect' &&
        p.age >= 16,
    )
    .sort((a, b) => overall(b) - overall(a));
}
export function calendar(l: League, country: string) {
  const nations = [
    ...new Set(
      Object.values(l.players)
        .map(nation)
        .filter((n): n is string => !!n && n !== country),
    ),
  ].sort((a, b) => roll(l.seed + a + country + l.season) - roll(l.seed + b + country + l.season));
  return Array.from({ length: nations.length ? 15 : 0 }, (_, i) => ({
    date: new Date(Date.UTC(l.season, [0, 2, 6, 8, 10][Math.floor(i / 3)]!, 4 + (i % 3) * 4))
      .toISOString()
      .slice(0, 10),
    opponent: nations[Math.floor(i / 3) % nations.length]!,
    event: (i < 6 && worldEvent(l.season)) || 'Bilateral',
  }));
}
export function selectNation(l: League, country: string, ids: string[], captain: string) {
  const pool = eligibleNation(l, country);
  if (
    ids.length > 15 ||
    ids.length !== new Set(ids).size ||
    ids.some((id) => !pool.some((p) => p.id === id)) ||
    (captain && !ids.includes(captain)) ||
    l.phase === 'recap'
  )
    return l;
  return { ...l, revision: l.revision + 1, national: { country, ids, captain, year: l.season } };
}
