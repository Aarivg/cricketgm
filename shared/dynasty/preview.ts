import { forecasts } from './analytics.ts';
import { projection } from './potential.ts';
import { overall } from './lineup.ts';
import { leagueStrengths } from './strength.ts';
import type { League } from './types.ts';

export interface Preview {
  season:number;
  rows:{team:string;wins:number;low:number;high:number;top:number;title:number;meanRank:number}[];
  picks:{team:string;id:string;ovr:number;pot:number;starter:boolean}[];
}

// Capture at squad lock so later results, injuries and transfers cannot rewrite the predictions.
export function preseason(l:League):Preview {
  const {strengths}=leagueStrengths(l);
  const rows=forecasts(l,1000).map(r=>({team:r.teamId,wins:r.expected,low:r.low,high:r.high,
    top:r.top,title:r.title,meanRank:r.meanRank})).sort((a,b)=>a.meanRank-b.meanRank);
  const picks=rows.flatMap(({team})=>{
    const strength=strengths[team]!;
    const candidates=Object.values(l.players).filter(p=>p.contract?.teamId===team && p.age<=25 && overall(p)<81).map(p=>{
      const ovr=overall(p),pot=projection(l,p).pot;
      const starter=strength.xi.includes(p.id);
      const competition=strength.xi.map(id=>l.players[id]).filter(q=>q?.role===p.role);
      const gap=competition.length?Math.max(0,Math.min(...competition.map(q=>overall(q!)))-ovr):0;
      const previous=p.seasons.find(s=>s.season===l.season-1);
      const score=pot-ovr+(starter?7:0)-gap+(previous?.m?1:0)-(previous&&previous.m>=10?3:0);
      return {team,id:p.id,ovr,pot,starter,score};
    }).filter(x=>x.pot>x.ovr && x.score>0).sort((a,b)=>b.score-a.score);
    const best=candidates[0];
    return best?[{team,id:best.id,ovr:best.ovr,pot:best.pot,starter:best.starter}]:[];
  });
  return {season:l.season,rows,picks};
}
