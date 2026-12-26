import { changeDetails } from './evolution.ts';
import {tour} from './tours.ts'
import { archiveMatch, rivalry } from './rivalry.ts';
import { requestsMove } from './career.ts';
import { standings } from './season.ts';
import { formatCr } from '../money.ts';
import type { Fixture, League } from './types.ts';

export interface Story {
  tag:string; title:string; detail:string;
  player?:string; match?:Fixture; fan?:string;
}

export function newsroom(l: League, mine=false): Story[] {
  const stories:Story[] = [];
  const change = l.rules.amendments?.find(c=>c.season===l.season);
  if (change) stories.push({tag:'League rules',title:l.season+' rule change',detail:changeDetails(change)});
  const threads=new Map<string,NonNullable<League['negotiationLog']>>()
  for(const e of l.negotiationLog??[])if(e.year>=l.season-1)threads.set(e.name,[...threads.get(e.name)??[],e])
  for(const [name,entries] of [...threads].reverse().slice(0,4))if(entries.length>1)stories.push({tag:'Deal timeline',title:name+' · '+entries.at(-1)!.detail,detail:entries.slice(-4).map(e=>e.date+' '+e.detail).join(' → ')})
  for(const h of l.history.slice(-2))for(const g of h.matches?.filter(m=>m.stage==='F')??[]){
    const next=l.fixtures.find(f=>!f.result&&[f.home,f.away].includes(g.home)&&[f.home,f.away].includes(g.away))
    if(next&&(!mine||[next.home,next.away].includes(l.userTeam)))stories.push({tag:'Final rematch',title:next.home+' host '+next.away,detail:g.winner+' won their '+h.season+' final. They meet again on '+next.date+'.',match:next})
  }
 for (const [id, r] of Object.entries(l.rights ?? {})) {
   if (r.year !== l.season || !l.affiliate || r.closed) continue;
   const name = tour(l.affiliate.index, l.seed, l.season, 0, l.affiliate).roster.find((p) => p.id === id)?.name;
   if (!name) continue;
   const signed = Object.values(l.players).find((p) => p.name === name)?.contract;
   const state = signed
     ? 'Signed with ' + signed.teamId
     : r.rival
       ? 'Matching deadline · round ' + (r.round + 2)
       : 'Agent counters';
   stories.push({
     tag: 'Transfer watch',
     title: name + ' · ' + state,
     detail: (r.rival ?? l.affiliate.club) + ' offered terms worth ' + formatCr(r.ask),
   });
 }
 for (const p of Object.values(l.players))
   if (p.promise?.broken && p.promise.year >= l.season - 1 && (!mine || p.promise.club === l.userTeam))
     stories.push({
       tag: 'Dispute',
       title: p.name + ' missed guaranteed appearances',
       detail: p.promise.club + ' owe compensation' + (p.promise.release ? ' and a release option.' : '.'),
       player: p.id,
     });
 if (l.gmDeal?.year === l.season)
   stories.push({
     tag: 'Board',
     title: l.gmDeal.team + ' appoint new GM',
     detail: l.gmDeal.mandate + ' · contract through ' + l.gmDeal.until,
   });
 for (const id of Object.keys(l.teams))
   if (l.history.length && !l.history.at(-1)!.table.some((t) => t.teamId === id) && (!mine || id === l.userTeam))
     stories.push({
       tag: 'Expansion',
       title: id + ' enter the league',
       detail: 'The new ownership group starts its first season.',
     });

  const a = l.affiliate;
  if (a && (!mine || a.owner === l.userTeam)) {
    for (const m of a.moves
      .filter((m) => m.season === l.season)
      .slice(-2)
      .reverse())
      stories.push({
        tag: 'Affiliate',
        player: m.id,
        title: m.name + ' · ' + (m.end !== undefined ? 'Recalled' : m.kind),
        detail: a.owner + ' / ' + a.club + ' · ' + (m.duty ?? 'Senior squad'),
      });
    if (a.joined === l.season)
      stories.push({
        tag: 'Ownership',
        title: a.owner + ' acquire ' + a.club,
        detail: 'Development loans and promotion rights are open.',
      });
  }
  for (const h of (l.hirings ?? [])
    .filter((h) => h.season === l.season && (!mine || h.team === l.userTeam))
    .slice(-2))
    stories.push({ tag: 'Staff', title: h.team + ' hire ' + h.name, detail: h.role + ' through ' + h.until });
  const rumor = Object.values(l.players).find(
    (p) => p.mood?.request && p.contract && (!mine || p.contract.teamId === l.userTeam),
  );
  if (rumor)
    stories.push({
      tag: 'Rumour',
      title: rumor.name + ' could seek a move',
      player: rumor.id,
      detail: 'Playing time is a concern at ' + rumor.contract!.teamId + '. No agreement announced.',
    });
  const trades = (l.trades ?? []).filter(t => t.season === l.season && (!mine || t.club === l.userTeam));
  const reported = new Set(trades.flatMap(t => [...t.give,...t.get]));
  for (const t of trades.slice(-3).reverse()) {
    const packageText = (ids: string[], cash: number) => [
      ...ids.map(id => l.players[id]!.name), ...(cash > 0 ? [formatCr(cash)] : []),
    ].join(' and ');
    stories.push({ tag: 'Trade confirmed', player: t.get[0] ?? t.give[0],
      title: t.club + ' receive ' + packageText(t.get,-t.cash) + ' from ' + t.partner,
      detail: t.partner + ' receive ' + packageText(t.give,t.cash) + ' in return.' + (t.reason ? ' ' + t.reason : '') });
  }
  const played = l.fixtures.filter(f=>f.result && (!mine || [f.home,f.away].includes(l.userTeam)));
  for (const m of played.slice(-10).reverse()) {
    const result = m.result!, f = archiveMatch(m), loser = f.winner===f.home ? f.away : f.home;
    if (f.winner === 'NR') {
      stories.push({
        tag: 'Rain',
        title: f.home + ' and ' + f.away + ' share points',
        detail: 'Chase washed out',
      });
      continue;
    }
    const derby = rivalry(l,f.home,f.away,l.fixtures.indexOf(m));
    const star = l.players[f.best]!.name;
    const fan = f.close ? 'I couldn’t sit down for that last over.' :
      derby.rating>=24 ? 'Beating '+loser+' makes this one special.' :
      result.innings[1].teamId===f.winner ? 'That’s how you time a chase!' : 'Give that bowling attack some credit.';
    stories.push({
      tag:f.stage==='F' ? 'Champions' : f.superOver ? 'Super Over' : derby.rating>=24 ? 'Rival watch' : f.close ? 'Thriller' : 'Match report',
      title:f.winner+' beat '+loser+(f.superOver ? ' in a Super Over' : ' by '+f.margin),
      detail:f.score+' · '+(result.recap ?? 'Player of the match '+star),
      match:m, fan:f.winner+' supporter · “'+fan+'”',
    });
    for (const injury of result.injuries ?? []) {
      stories.push({tag:'Injury update', title:l.players[injury.id]!.name+' sidelined for '+injury.matches+' matches',
        detail:injury.teamId+' · '+injury.what, player:injury.id});
    }
  }
  const players = Object.values(l.players).filter(p=>p.contract && (!mine || p.contract.teamId===l.userTeam));
  for (const p of players.filter(p=>Math.abs(p.profile.streak)>=3).sort((a,b)=>Math.abs(b.profile.streak)-Math.abs(a.profile.streak)).slice(0,4)) {
    stories.push({tag:'Form watch', title:p.name+(p.profile.streak>0?' in a purple patch':' under pressure'),
      detail:Math.abs(p.profile.streak)+' straight '+(p.profile.streak>0?'strong':'quiet')+' outings for '+p.contract!.teamId, player:p.id});
  }
  for (const p of players.filter(p=>p.contract!.since<l.season && requestsMove(l,p)).slice(0,3)) {
    stories.push({tag:'Transfer rumour', title:'Could '+p.name+' leave '+p.contract!.teamId+'?',
      detail:'Limited appearances last season could prompt a move. No deal confirmed.',player:p.id});
  }
  for (const move of l.transactions.filter(t=>t.season===l.season && !(t.type === 'transferred' && reported.has(t.playerId)) && t.teamId && (!mine || t.teamId===l.userTeam)
    && ['bought','drafted','transferred','retired','renewed'].includes(t.type)).reverse()
    .sort((a,b)=>Number(b.type==='transferred')-Number(a.type==='transferred') || (b.amount??0)-(a.amount??0)).slice(0,10)) {
    stories.push({tag:'Confirmed · '+move.type, title:move.teamId+' · '+l.players[move.playerId]!.name,
      detail:[move.amount ? formatCr(move.amount) : '',move.note].filter(Boolean).join(' · '), player:move.playerId});
  }
  return stories;
}

export function powerRankings(l: League) {
  const recent = l.fixtures.filter(f=>f.result && f.stage==='league');
  const week = Math.floor((Date.parse(recent.at(-1)?.date ?? '2027-01-01')-Date.parse(recent[0]?.date ?? '2027-01-01'))/604800000)+1;
  const rank = (games:Fixture[]) => standings(Object.keys(l.teams),games,l.rules).map(row=>{
    const form = games.filter(f=>f.home===row.teamId || f.away===row.teamId).slice(-5)
      .map(f=>f.result!.winner===row.teamId?'W':'L');
    const score = (row.wins+1)/(row.played+2) + (form.filter(x=>x==='W').length+1)/(form.length+2);
    return {id:row.teamId, form:form.join(' '), score};
  }).sort((a,b)=>b.score-a.score);
  const previous = rank(recent.filter(f=>Date.parse(f.date)<Date.parse(recent[0]!.date)+(week-1)*604800000));
  return {week, rows:recent.length ? rank(recent).map((r,i)=>({...r,change:week===1 ? 0 : previous.findIndex(x=>x.id===r.id)-i})) : []};
}
