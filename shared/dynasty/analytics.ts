import { playoffPlaces } from './season.ts';
import { hash, mulberry32 } from '../rng.ts';
import { table } from './league.ts';
import { autoPick } from './lineup.ts';
import { leagueStrengths } from './strength.ts';
import type { League, TableRow } from './types.ts';

export function projectedNRR(row:TableRow, scored:number, allowed:number, balls:number) {
  return 6*((row.runsFor+scored)/(row.ballsFor+balls)-(row.runsAgainst+allowed)/(row.ballsAgainst+balls));
}

// Independent random stream. Existing results are fixed, including any completed knockout games.
export function forecasts(l:League) {
  const rows = table(l), { strengths } = leagueStrengths(l);
  const rnd = mulberry32(hash(l.seed+'|forecast|'+l.season));
  const open = l.fixtures.filter(f => !f.result && f.stage==='league');
  const played = l.fixtures.filter(f => f.result && f.stage!=='league');
  const sample = 500, places = playoffPlaces(l);
  const totals = Object.fromEntries(rows.map(r => [r.teamId,{ top:0, bye:0, title:0, byWins:new Map<number,[number,number]>() }]));
  const win = (a:string,b:string,home=0) => rnd() < 1/(1+Math.exp((strengths[b]!.overall-strengths[a]!.overall-home)/8)) ? a : b;
  for (let i=0;i<sample;i++) {
    const extra = Object.fromEntries(rows.map(r=>[r.teamId,0]));
    for (const f of open) extra[win(f.home,f.away,1)]!++;
    const order = rows.map(r => ({ id:r.teamId, wins:r.wins+extra[r.teamId]!, tie:r.nrr+(rnd()-.5)*Math.min(1,open.length/10) }));
    if (open.length) order.sort((a,b)=>b.wins-a.wins || b.tie-a.tie);
    for (const [rank,{id}] of order.entries()) {
      const stat = totals[id]!, n = extra[id]!;
      const line = stat.byWins.get(n) ?? [0,0];
      line[1]++;
      if (rank<2) stat.bye++;
      if (rank<places) { stat.top++; line[0]++; }
      stat.byWins.set(n,line);
    }
    const [a,b,c,d] = order.map(x=>x.id) as [string,string,string,string];
    if (places === 6) {
      const seeds = order.map(x => x.id);
      const wc = [played[0]?.result?.winner ?? win(c,seeds[5]!,1), played[1]?.result?.winner ?? win(d,seeds[4]!,1)]
        .sort((x,y) => seeds.indexOf(y)-seeds.indexOf(x));
      const first = played[2]?.result?.winner ?? win(a,wc[0]!,1);
      const second = played[3]?.result?.winner ?? win(b,wc[1]!,1);
      totals[played[4]?.result?.winner ?? win(first,second)]!.title++;
      continue;
    }
    const q1 = played[0]?.result?.winner ?? win(a,b);
    const elim = played[1]?.result?.winner ?? win(c,d);
    const q2 = played[2]?.result?.winner ?? win(q1 === a ? b : a,elim);
    totals[played[3]?.result?.winner ?? win(q1,q2)]!.title++;
  }
  return rows.map(r => {
    const t = totals[r.teamId]!;
    const target = [...t.byWins].sort(([a],[b])=>a-b).find(([,v])=> v[1]>=5 && v[0]/v[1]>=.75);
    return { ...r, top: t.top*100/sample, topTwo:t.bye*100/sample, title:t.title*100/sample, target:target?.[0],
      left:open.filter(f => f.home===r.teamId || f.away===r.teamId).length };
  });
}

export function legends(l:League) {
  const seasons = new Set(l.history.map(h=>h.season));
  const pool = Object.values(l.players).flatMap(p=>{
    const lines=p.seasons.filter(s=>seasons.has(s.season));
    if (!lines.length || p.origin==='prospect') return [];
    const bat = lines.reduce((a,s)=>a+s.runs,0);
    const bowl = lines.reduce((a,s)=>a+s.wkts*22,0);
    const score = (bat+bowl)/100;
    return [{...p,form:0,bat:p.role==='PACE'||p.role==='SPIN'?0:score,bowl:p.role==='BAT'||p.role==='WK'?0:score}];
  });
  return autoPick(pool,l.rules,null) ?? [];
}
