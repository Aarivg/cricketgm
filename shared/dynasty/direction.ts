import { overall } from './lineup.ts';
import { leagueRounds,playoffPlaces,standings } from './season.ts';
import type { League,DPlayer } from './types.ts';

export type Direction='Contend'|'Rebuild'|'Develop'|'Compete';
interface Plan { mode:Direction; age:number; young:number; reason:string }
const cache=new WeakMap<League,Map<string,Plan>>();

// A strategy lasts through an auction and only pivots on sustained evidence during the season.
export function direction(l:League,id:string):Plan {
  let plans=cache.get(l);
  if(!plans) cache.set(l,plans=new Map());
  const known=plans.get(id);
  if(known) return known;
  const prior=l.history.slice(-2).flatMap(h=>h.table.filter(r=>r.teamId===id));
  const last=prior.at(-1);
  const squad=Object.values(l.players).filter(p=>p.contract?.teamId===id).sort((a,b)=>overall(b)-overall(a));
  const core=squad.slice(0,11);
  const age=core.reduce((sum,p)=>sum+p.age,0)/Math.max(1,core.length);
  const young=squad.filter(p=>p.age<=24 && overall(p)>=65).length;
  const qualified=l.history.at(-1)?.playoffs.some(f=>f.home===id||f.away===id);
  const style=l.teams[id]!.style;
  let mode:Direction='Compete', reason='Fill gaps without sacrificing depth';
  if(last && qualified){
    mode='Contend'; reason='Playoff core returning from a #'+last.rank+' finish';
  } else if(last && (prior.length===2 && prior.every(r=>r.wins/r.played<.43) || age>=30 && last.wins/last.played<.5)){
    mode='Rebuild'; reason=age>=30?'Aging core missed the playoffs':'Two losing seasons below 43%';
  } else if(young>=5 || style==='youth'){
    mode='Develop'; reason='Create opportunities for young players';
  } else if(!last && (style==='win-now'||style==='stars')){
    mode='Contend'; reason='Ownership prioritizes an immediate title run';
  }
  if(l.phase==='season'||l.phase==='playoffs'){
    const table=standings(Object.keys(l.teams),l.fixtures,l.rules);
    const row=table.find(r=>r.teamId===id)!;
    const total=leagueRounds(l.fixtures), cut=table[playoffPlaces(l)-1]!;
    if(row.played>=total/2){
      const gap=(cut.points-row.points)/l.rules.season.pointsForWin;
      if(row.rank<=playoffPlaces(l) && row.wins>=row.played*.55){
        mode='Contend'; reason='Inside the playoff places at '+row.wins+'–'+row.losses;
      }else if(gap>=2 || gap>total-row.played){
        mode='Rebuild'; reason='Trailing the playoff cut by '+gap+' wins';
      }else if(Math.abs(gap)<=1){
        mode='Compete'; reason='Within one win of the playoff cut';
      }
    }
  }
  const plan={mode,age,young,reason};
  plans.set(id,plan);
  return plan;
}

export function timelineFit(mode:Direction,p:DPlayer,year:number){
  const young=p.age<=25, ready=overall(p)>=78;
  const control=(p.contract?.until??year)>year;
  switch(mode){
    case 'Rebuild': return young ? (control?1.23:1.14) : p.age>=31 ? .76 : .97;
    case 'Develop': return young ? 1.13 : p.age>=32 ? .9 : 1;
    case 'Contend': return ready ? 1.11 : young && overall(p)<69 ? .92 : 1;
    default: return 1;
  }
}
