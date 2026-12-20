import { clubLines, clubSeason } from './clubStats.ts';
import { hash } from '../rng.ts';
import { autoPick } from './lineup.ts';
import type { League } from './types.ts';

// Replay roster assignments from the saved payrolls. Reserve a long-serving player's
// number between clubs so that it is still available for retirement.
export function shirtNumbers(l:League, team:string) {
  const shirts = new Map<string,number>();
  const appearances = new Map<string,number>();
  const reserved = new Set<number>();
  function assign(ids:string[], year:number) {
    const used = new Set(reserved);
    for (const id of ids) if (shirts.has(id)) used.add(shirts.get(id)!);
    for (const id of ids.sort()) {
      if (!shirts.has(id)) {
        let number = hash(team+'|shirt|'+id)%99+1;
        if (used.size>=99) number=100;
        while (used.has(number)) number=number>=100 ? number+1 : number%99+1;
        shirts.set(id,number);
        used.add(number);
      }
      const played = l.players[id] ? clubSeason(l.players[id],year,team)?.m ?? 0 : 0;
      const count = (appearances.get(id)??0)+played;
      appearances.set(id,count);
      if (count>=30) reserved.add(shirts.get(id)!);
    }
    for (const [id,n] of shirts) if (!ids.includes(id) && !reserved.has(n)) shirts.delete(id);
  }
  for (const h of l.history) {
    const ids = h.payroll ? Object.keys(h.payroll).filter(id=>h.payroll![id]![0]===team)
      : Object.keys(l.players).filter(id=>l.players[id]!.seasons.some(s=>s.teamId===team && s.season===h.season));
    const former = (l.trades ?? []).filter(t => t.season === h.season)
      .flatMap(t => team === t.club ? t.give : team === t.partner ? t.get : []);
    assign([...new Set([...ids,...former])],h.season);
  }
  if (l.phase!=='recap') assign(Object.keys(l.players).filter(id=>l.players[id]!.contract?.teamId===team),l.season);
  return shirts;
}

export function franchiseLegacy(l:League,team:string) {
  const years = l.history.filter(h=>h.table.some(t=>t.teamId===team));
  const titles = years.filter(h=>h.champion===team);
  const numbers = shirtNumbers(l,team);
  const players = Object.values(l.players).flatMap(p=>{
    const lines=p.seasons.flatMap(clubLines).filter(s=>s.teamId===team && s.m>0 && years.some(h=>h.season===s.season));
    if (!lines.length || p.origin==='prospect') return [];
    const runs=lines.reduce((n,s)=>n+s.runs,0), wickets=lines.reduce((n,s)=>n+s.wkts,0);
    const games=lines.reduce((n,s)=>n+s.m,0);
    const rings=titles.filter(h=>lines.some(s=>s.season===h.season)).length;
    return [{p,runs,wickets,games,rings,points:runs+22*wickets+100*rings}];
  }).sort((a,b)=>b.points-a.points);
  const pool=players.map(({p,points})=>({...p,form:0,bat:points/100,bowl:points/100}));
  const xi=autoPick(pool,l.rules,null) ?? [];
  const meetings=new Map<string,{wins:number;losses:number}>();
  for (const h of years) for (const [a,b,winner] of h.games??[]) {
    if (a!==team && b!==team) continue;
    const rival=a===team?b:a;
    const record=meetings.get(rival)??{wins:0,losses:0};
    if (winner===team) record.wins++; else record.losses++;
    meetings.set(rival,record);
  }
  const games=years.flatMap(h=>h.matches??[]).filter(m=>m.home===team || m.away===team);
  const impact=(m:typeof games[number])=>(m.stage==='F'?8:m.stage!=='league'?3:0)+(m.close?4:0)+(m.superOver?6:0)+(m.winner===team?1:0);
  const classics=games.sort((a,b)=>impact(b)-impact(a)).slice(0,5);
  const retired=players.filter(x=>x.p.retired && x.games>=30 && numbers.has(x.p.id));
  const mostRuns=[...players].sort((a,b)=>b.runs-a.runs)[0];
  const mostWickets=[...players].sort((a,b)=>b.wickets-a.wickets)[0];
  return {players,xi,years,titles,meetings,classics,retired,numbers,mostRuns,mostWickets};
}
