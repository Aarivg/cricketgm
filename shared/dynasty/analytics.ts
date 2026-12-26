import { playoffPlaces } from './season.ts';
import { hash, mulberry32 } from '../rng.ts';
import { table } from './league.ts';
import { autoPick, overall } from './lineup.ts';
import { leagueStrengths } from './strength.ts';
import type { League, TableRow } from './types.ts';

export function projectedNRR(row:TableRow, scored:number, allowed:number, balls:number) {
  return 6*((row.runsFor+scored)/(row.ballsFor+balls)-(row.runsAgainst+allowed)/(row.ballsAgainst+balls));
}

// Independent random stream. Existing results are fixed, including any completed knockout games.
export function forecasts(l:League,sample=500) {
  const rows = table(l), { strengths } = leagueStrengths(l);
  const rnd = mulberry32(hash(l.seed+'|forecast|'+l.season));
  const open = l.fixtures.filter(f => !f.result && f.stage==='league');
  const played = l.fixtures.filter(f => f.result && f.stage!=='league');
  const places = playoffPlaces(l);
  const upper=new Set(l.rules.tiers?.upper??l.rules.format?.upper);
  const ratings:Record<string,number>={};
  const absences:Record<string,number[]>={};
  for(const {teamId:id} of rows){
    const team=strengths[id]!;
    const momentum=team.xi.reduce((n,id)=>n+(l.players[id]?.form??0),0)/Math.max(1,team.xi.length);
    ratings[id]=momentum*.3+.68*team.overall+.12*team.batting+.12*team.bowling+.08*team.depth;
    const dates=open.filter(f=>f.home===id||f.away===id).map(f=>f.date);
    absences[id]=dates.map((date,i)=>team.xi.reduce((n,pid)=>{
      const p=l.players[pid];
      if(!p || (!p.onLoan&&!(p.availableAfter && p.availableAfter>=date) && (p.injury?.left??0)<=i)) return n;
      return n+Math.max(.2,(overall(p)-team.depth)/11);
    },0));
  }
  const games=open.map(f=>({a:f.home,b:f.away,home:1-absences[f.home]!.shift()!+absences[f.away]!.shift()!}));
  const totals = Object.fromEntries(rows.map(r => [r.teamId,{ ranks:0, wins:[] as number[], top:0, bye:0, title:0, byWins:new Map<number,[number,number]>() }]));
  const form:Record<string,number>={};
  const win = (a:string,b:string,home=0) => rnd() < 1/(1+Math.exp((form[b]!-form[a]!-home)/8)) ? a : b;
  for (let i=0;i<sample;i++) {
    const extra = Object.fromEntries(rows.map(r=>[r.teamId,0]));
    for(const r of rows) form[r.teamId]=ratings[r.teamId]!+(rnd()+rnd()-1)*3;
    const bonus:Record<string,number>={};
    for (const f of games) {
      const winner=win(f.a,f.b,f.home);
      extra[winner]!++;
      // Estimate decisive margins separately so the wins distribution counts matches only.
      if(l.rules.bonusPoint && rnd()<.18) bonus[winner]=(bonus[winner]??0)+1;
    }
    const order = rows.map((r) => ({
      id: r.teamId,
      wins: r.wins + extra[r.teamId]!,
      points: r.points + extra[r.teamId]!*l.rules.season.pointsForWin + (bonus[r.teamId]??0),
      tie: r.nrr + (rnd() - 0.5) * Math.min(1, open.length / 10),
    }));
    if (open.length) order.sort((a,b)=>Number(upper.has(b.id))-Number(upper.has(a.id))||b.points-a.points || b.wins-a.wins || b.tie-a.tie);
    for (const [rank,{id}] of order.entries()) {
      const stat = totals[id]!, n = extra[id]!;
      stat.ranks+=rank+1;stat.wins.push(order[rank]!.wins);
      const line = stat.byWins.get(n) ?? [0,0];
      line[1]++;
      if (rank<2) stat.bye++;
      if (rank<places) { stat.top++; line[0]++; }
      stat.byWins.set(n,line);
    }
    const [a,b,c,d] = order.map(x=>x.id) as [string,string,string,string];
    if(places===8){
      const q=[0,1,2,3].map(i=>played[i]?.result?.winner??win(order[i]!.id,order[7-i]!.id,1));
      const first=played[4]?.result?.winner??win(q[0]!,q[3]!,1);
      const second=played[5]?.result?.winner??win(q[1]!,q[2]!,1);
      totals[played[6]?.result?.winner??win(first,second)]!.title++;
      continue;
    }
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
    const sorted=t.wins.sort((a,b)=>a-b);
    return { ...r,expected:sorted.reduce((sum,w)=>sum+w,0)/sample,meanRank:t.ranks/sample,
      low:sorted[Math.floor(.1*sample)]!,high:sorted[Math.floor(.9*sample)]!,top: t.top*100/sample, topTwo:t.bye*100/sample, title:t.title*100/sample, target:target?.[0],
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
