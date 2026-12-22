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
    if (score<70 || p.age<16) continue;
    const pool = pools.get(country) ?? [];
    pool.push({p,score});
    pools.set(country,pool);
  }
  for (const pool of pools.values()) {
    const squad = pool.sort((a,b)=>b.score-a.score).slice(0,15).map(x=>x.p);
    const captain = [...squad].sort((a,b)=>attributes(b).leadership-attributes(a).leadership)[0];
    for (const p of squad) {
      const event = worldEvent(l.season);
      const cup = event==='T20 World Cup' && odiOnly.has(p.name) ? '' : event;
      const games = 5 + Math.floor(draw(p,'games')*10);
      const cupGames = cup ? Math.min(games,3+Math.floor(draw(p,'cup')*5)) : 0;
      let runs=0, hundreds=0, wickets=0, cupRuns=0, cupWickets=0;
      for (let i=0;i<games;i++) {
        const limit = i<cupGames && cup==='T20 World Cup' ? 95 : 147;
        const score = Math.floor(limit * (p.bat/90)**2 * draw(p,'bat'+i)**2.4);
        const taken = Math.floor(5.5 * (p.bowl/86)**2 * draw(p,'bowl'+i)**2);
        runs += score; wickets += taken;
        if (score>=100) hundreds++;
        if (i<cupGames) { cupRuns+=score; cupWickets+=taken; }
      }
      const line = {season:l.season,games,runs,hundreds,wickets,cup,cupRuns,cupWickets,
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
