import { clubSeason, salaryAt } from './clubStats.ts';
import type { League } from './types.ts';

interface Return { team:string; arrivals:string[]; cash:number }
interface Exchange { season:number; date:string; sides:Return[] }
export function exchanges(l:League):Exchange[]{
  const groups=new Map<string,Exchange>();
  for(const t of l.transactions){
    if(!t.exchange||!t.teamId||t.type!=='transferred') continue;
    const {id,from,fee}=t.exchange;
    const deal:Exchange=groups.get(id)??{season:t.season,date:'',sides:[]};
    groups.set(id,deal);
    for(const team of [from,t.teamId]){
      let side=deal.sides.find(s=>s.team===team);
      if(!side){side={team,arrivals:[],cash:0};deal.sides.push(side);}
      if(team===from) side.cash+=fee;
      else {side.arrivals.push(t.playerId);side.cash-=fee;}
    }
  }
  const trades=(l.trades??[]).map(t=>({season:t.season,date:t.date,sides:[
    {team:t.club,arrivals:t.get,cash:-t.cash},{team:t.partner,arrivals:t.give,cash:t.cash}
  ]}));
  return [...groups.values(),...trades].sort((a,b)=>b.season-a.season||b.date.localeCompare(a.date));
}

function baselines(l:League){
  const years=new Map<number,{runs:number;outs:number;balls:number;conceded:number;wickets:number;bowled:number}>();
  for(const p of Object.values(l.players)) for(const s of p.seasons){
    const row=years.get(s.season)??{runs:0,outs:0,balls:0,conceded:0,wickets:0,bowled:0};
    row.runs+=s.runs;row.outs+=s.outs;row.balls+=s.balls;
    row.conceded+=s.conceded;row.wickets+=s.wkts;row.bowled+=s.bowlBalls;
    years.set(s.season,row);
  }
  return years;
}

export function tradeReviews(l:League){
  const rates=baselines(l);
  return exchanges(l).map(deal=>{
    const sides=deal.sides.map(side=>{
      let runs=0,wickets=0,matches=0,cost=0,impact=0;
      for(const id of side.arrivals){
        const player=l.players[id]!;
        for(let y=deal.season;y<=l.season;y++){
          const line=clubSeason(player,y,side.team),base=rates.get(y);
          const salary=salaryAt(l,id,y,side.team);
          if(!line && !salary) break;
          cost+=salary;
          if(line&&base){
            runs+=line.runs; wickets+=line.wkts; matches+=line.m;
            const batting=(base.runs-7*base.outs)/Math.max(1,base.balls);
            const bowling=(base.conceded-7*base.wickets)/Math.max(1,base.bowled);
            impact+=line.runs-7*line.outs-(batting-.12)*line.balls;
            impact+=(bowling+.12)*line.bowlBalls-line.conceded+7*line.wkts;
          }
          const exit=l.trades?.some(t=>t.season===y && (t.club===side.team?t.give:t.partner===side.team?t.get:[]).includes(id));
          if(exit) break;
        }
      }
      return {...side,runs,wickets,matches,cost,impact:Math.round(impact),value:impact+(side.cash-cost)*.07};
    }).sort((a,b)=>b.value-a.value);
    const games=sides.reduce((n,s)=>n+s.matches,0);
    const verdict=games<8?'Too early to call':sides[0]!.value-sides[1]!.value<15?'Close deal':sides[0]!.team+' ahead';
    return {...deal,sides,verdict};
  });
}
