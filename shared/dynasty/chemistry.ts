import type { DPlayer, League } from './types.ts';
export function chemistry(l: League, team: string, players: DPlayer[]) {
  const pair: Record<string, number> = {};
  for(const year of l.history.slice(-3)){
    if(year.season>=l.season)continue
    for(const g of year.matches??[]){
      const stand=g.card?.find(i=>i.teamId===team)?.stand
      if(!stand)continue
      const id=[...stand.pair].sort().join('|')
      pair[id]=Math.min(1.2,(pair[id]??0)+stand.runs/150*Math.pow(.55,l.season-year.season))
    }
  }
  for (const f of l.fixtures) {
    const s = f.result?.innings.find((i) => i.teamId === team)?.stand;
    if (!s) continue;
    const key = [...s.pair].sort().join('|');
    pair[key] = Math.min(1.8, (pair[key] ?? 0) + s.runs / 150);
  }
  const disputes = players.filter((p) => p.mood?.request || p.promise?.broken).length;
  const cohesion = players.filter((p) => p.contract && p.contract.since < l.season).length / 11;
  return { pair, disputes, cohesion, boost: Math.max(-2, cohesion - disputes * 0.4) };
}
