import type { Fixture, TableRow } from './types.ts';

// Only declare a lock if it holds even with every points tie going against us.
// Enumerate the last fixtures exactly. Earlier in the season use conservative win bounds.
export function raceBounds(rows:TableRow[], open:Fixture[], picks:Record<string,string>={}) {
  const wins = rows.map(r=>r.wins);
  const index = new Map(rows.map((r,i)=>[r.teamId,i]));
  const games:[number,number][] = [];
  for (const f of open) {
    const pick=picks[f.id];
    if (pick===f.home || pick===f.away) wins[index.get(pick)!]!++;
    else games.push([index.get(f.home)!,index.get(f.away)!]);
  }
  const ranks=rows.map(r=>({id:r.teamId,best:rows.length,worst:1}));
  if (!open.length) return rows.map(r=>({id:r.teamId,best:r.rank,worst:r.rank}));
  const left=wins.map((_,i)=>games.filter(g=>g.includes(i)).length);
  const enumerate=games.length<=11;
  function visit(k:number) {
    if (enumerate && k<games.length) {
      for (const i of games[k]!) { wins[i]!++; visit(k+1); wins[i]!--; }
      return;
    }
    for (const [i,r] of ranks.entries()) {
      let best=1,worst=1;
      for (let j=0;j<wins.length;j++) if (j!==i) {
        if (wins[j]!>wins[i]!+(enumerate?0:left[i]!)) best++;
        if (wins[j]!+(enumerate?0:left[j]!)>=wins[i]!) worst++;
      }
      r.best=Math.min(r.best,best);
      r.worst=Math.max(r.worst,worst);
    }
  }
  visit(0);
  return ranks;
}

export function raceStatus(bounds:{best:number;worst:number}, places:number) {
  if (bounds.worst<=2) return places===6 ? 'Bye secured' : 'Top two secured';
  if (bounds.worst<=places) return 'Qualified';
  if (bounds.best>places) return 'Eliminated';
  return 'In contention';
}

export function clinchScenario(rows:TableRow[], open:Fixture[], id:string, places:number) {
  const index=rows.findIndex(r=>r.teamId===id);
  const rank=(picks:Record<string,string>)=>raceBounds(rows,open,picks)[index]!;
  const current=rank({});
  if (current.best>places || current.worst<=2) return '';
  const cut=current.worst<=places ? 2 : places;
  const target=cut===2?'a top-two finish':'a playoff spot';
  const mine=open.find(f=>f.home===id || f.away===id);
  const picks=mine?{[mine.id]:id}:{};
  const line=mine?'a win against '+(mine.home===id?mine.away:mine.home):'';
  const intro=id+' clinch '+target+' with ';
  if (mine && rank(picks).worst<=cut) return intro+line+'.';
  if (open.length<=16) for (const f of open) {
    if (f.home===id || f.away===id) continue;
    for (const [winner,loser] of [[f.home,f.away],[f.away,f.home]] as const)
      if (rank({...picks,[f.id]:winner}).worst<=cut)
        return intro+(line?line+' and ':'')+winner+' beating '+loser+' on '+f.date+'.';
  }
  return 'Results and net run rate can still affect '+id+'’s position.';
}
