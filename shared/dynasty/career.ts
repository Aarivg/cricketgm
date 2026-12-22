import {commercial} from './business.ts'
import {roll} from '../rng.ts';
import { reputation } from './reputation.ts';
import { motivationEffects,happiness, personality } from './morale.ts';
import { salaryAt } from './clubStats.ts';
import { rivalryIncome } from './rivalry.ts';
import { squadOf, ratingValue } from './owners.ts';
import { capFor, isMegaSeason } from './rules.ts';
import { overall } from './lineup.ts';
import type { Career, DPlayer, League, MatchResult } from './types.ts';

export const newCareer = (): Career => ({ academy: 0, budget: 1000, spent: 0, fans: 50, scouts: [], offers: {}, toss: 'auto' });
export const academyPrice = (level: number) => 350 + level * 250;
export const scoutPrice = 25;

export function finances(l: League) {
  const played = l.fixtures.filter(f => f.result && (f.home === l.userTeam || f.away === l.userTeam));
  const wins = played.filter(f => f.result!.winner === l.userTeam).length;
  const playoffs = played.some(f => f.stage !== 'league');
  const payroll = Object.keys(l.players).reduce((sum, id) => sum + salaryAt(l,id,l.season,l.userTeam), 0);
  const sales = (l.trades ?? []).reduce((sum, t) => sum + (t.club === l.userTeam && t.season === l.season ? Math.max(0,-t.cash) : 0), 0);
  const cap = !l.rules.format && l.season === 2027 ? 13000 : capFor(l.rules, l.season);
  const gates = rivalryIncome(l);
  const price = l.ticket ?? 800,
    home = played.filter((f) => f.home === l.userTeam).length;
  const deal=commercial(l,l.userTeam);
  const tickets = played
    .filter((f) => f.home === l.userTeam)
    .reduce(
      (sum, f) =>
        sum +
        Math.round(
          price * (deal.capacity/100000) * Math.min(1, (f.result!.winner === l.userTeam ? 1.1 : 0.95) * Math.pow(800 / price, 1.3)),
        ),
      0,
    );
  const merchandise = l.career.fans * 8,
    sponsors = cap - 1600 - home * 200+deal.sponsor,
    affiliateIncome = l.affiliate?.owner === l.userTeam ? played.length * 5 : 0;
  const revenue = deal.sponsor-Math.round((deal.capacity-25000)*played.length/2000)+
    tickets -
    home * 200 +
    affiliateIncome +
    (l.career.departments?.Marketing ?? 0) * (5 * played.length + 10 * wins) +
    sales +
    gates +
    cap -
    1600 +
    wins * 170 +
    (playoffs ? 450 : 0) +
    l.career.fans * 8;
  const refunds=(l.trades??[]).filter(t=>t.season===l.season&&t.club===l.userTeam&&t.bonus).reduce((n,t)=>{
    const triggered=t.clause==='title'?played.some(f=>f.stage==='F'&&f.result?.winner===l.userTeam):t.clause==='playoffs'?playoffs:
      (l.players[t.get[0]!]!.seasons.find(s=>s.season===l.season)?.stints??l.players[t.get[0]!]!.seasons).some(s=>s.season===l.season&&s.teamId===l.userTeam&&s.m>=5);
    return n+(triggered?0:t.bonus!);
  },0);
  const profit = revenue - payroll - l.career.spent + refunds + (playoffs ? 0 : l.career.playoffEscrow??0);
  const bonus = (playoffs ? 300 : 0) + (profit > 0 ? 200 : 0);
  return {
    tickets,
    merchandise,
    sponsors,
    affiliateIncome,
    fans: l.career.fans,
    payroll,
    gates,
    sales,
    revenue,
    profit,
    playoffs,
    bonus,
  };
}

export function matchRecap(m: MatchResult, players: League['players']): string {
  const star = players[m.best]!;
  const batting = m.innings.flatMap(i => i.bat).find(x => x.id === star.id);
  const bowling = m.innings.flatMap(i => i.bowl).find(x => x.id === star.id);
  const spell = bowling && bowling.w ? `${bowling.w} for ${bowling.r}` : '';
  const knock = batting?.b ? `${batting.r} off ${batting.b}` : '';
  const trend = [...new Set(m.innings.flatMap(i => [...i.bat, ...i.bowl].map(x => x.id)))]
    .map(id => players[id]!).sort((a, b) => Math.abs(b.profile.streak) - Math.abs(a.profile.streak))[0]!;
  const streak = trend.profile.streak;
  const news = Math.abs(streak) >= 3 ? ` ${trend.name} has put together ${Math.abs(streak)} ${streak > 0 ? 'strong' : 'quiet'} games in a row.` : '';
  const finish = m.superOver ? 'in a Super Over' : `by ${m.margin}`;
  return `${m.winner} win ${finish}. Player of the match ${star.name} finishes with ${[knock, spell].filter(Boolean).join(' and ') || 'a decisive spell'}.${news}`;
}

export function awardRanks(l: League, year: number) {
  const rows = Object.values(l.players).flatMap(p => {
    const s = p.seasons.find(x => x.season === year);
    if (!s?.m) return [];
    return [{ p, s, points: s.runs + 22 * s.wkts }];
  }).sort((a, b) => b.points - a.points || a.p.id.localeCompare(b.p.id));
  return { mvp: rows, emerging: rows.filter(({ p }) => p.age - ((p.retired ?? l.season) - year) <= 23) };
}

export function seasonAwards(l: League, year: number) {
  const ranks = awardRanks(l,year);
  return { mvp:ranks.mvp[0], emerging:ranks.emerging[0] };
}

export function hallOfFame(l: League,all=false) {
  const years = new Set(l.history.map(h => h.season));
  const medals = l.history.flatMap(h => [h.topBat?.playerId, h.topBowl?.playerId, seasonAwards(l, h.season).mvp?.p.id]);
  return Object.values(l.players).flatMap(p => {
    const rows = p.seasons.filter(s => years.has(s.season));
    if (!rows.length) return [];
    const runs = rows.reduce((n, s) => n + s.runs, 0);
    const wickets = rows.reduce((n, s) => n + s.wkts, 0);
    const honours = medals.filter(id => id === p.id).length;
    return [{ p, runs, wickets, honours, points: runs + 22 * wickets + 200 * honours }];
  }).sort((a, b) => b.points - a.points || a.p.id.localeCompare(b.p.id)).slice(0, all?Infinity:10);
}

export function requestsMove(l: League, p:DPlayer) {
  return happiness(l,p)?.request ?? false;
}
export function tradeList(l: League, team:string) {
  return squadOf(l,team).sort((a,b) => overall(b)-overall(a)).slice(8)
    .filter(p => p.contract!.since < l.season && (requestsMove(l,p) || (p.seasons.find(s => s.season === l.season-1)?.m ?? 0) < 11));
}
export function windowPlayers(l: League) {
  if (l.phase !== 'offseason' || isMegaSeason(l.rules, l.season)) return [];
  const expired = l.transactions.filter(t => t.season === l.season && t.teamId === l.userTeam && t.type === 'expired')
    .map(t => l.players[t.playerId]!).filter(p => !p.contract);
  const available = Object.keys(l.teams).filter(id => id !== l.userTeam).flatMap(id =>
    tradeList(l,id));
  return [...expired, ...available];
}

export function agentTerms(l: League, p: DPlayer) {
  const mood=happiness(l,p);
  const staying=mood?.team===l.userTeam;
  const trait=personality(p);
  const premium=trait==='Loyal'&&staying?-.06:trait==='Money motivated'?.12:trait==='Winner'&&!l.history.at(-1)?.playoffs.some(f=>[f.home,f.away].includes(l.userTeam))?.07:trait==='Big market'?(50-l.career.fans)/600:0;
  const demand =
    trait === 'Leader'
      ? 'Leadership role'
      : trait === 'Ambitious'
        ? 'Regular XI'
        : trait === 'Winner'
          ? 'Playoff contention'
          : trait === 'Money motivated'
            ? 'Top salary'
            : 'Continuity';
  const rolePremium =
    staying && mood && demand === 'Regular XI' && mood.played < mood.games * 0.7
      ? 0.08
      : demand === 'Leadership role' && p.age < 27
        ? 0.04
        : 0;
  const adjustment = motivationEffects(p).premium+(staying&&mood&&mood.played<mood.games/2?motivationEffects(p).ambition:0)+
    rolePremium +
    (50 - reputation(l, l.userTeam).score) / 700 +
    premium +
    (staying && mood ? Math.min(0.2, Math.max(-0.07, (55 - mood.score) / 200)) : 0);
  const value = ratingValue(overall(p)) * (p.age < 26 ? 1.12 : 1) * (1+adjustment);
  const ask = Math.max(p.contract?.salary ?? 0, Math.ceil(value / 10) * 10);
  const fee = p.contract ? Math.ceil(ask * (requestsMove(l,p) ? .24 : .42)) : 0;
  const prior = l.career.offers[p.id] ?? 0;
  const floor = Math.max(p.contract?.salary ?? 0, Math.ceil(ask * (p.age < 26 ? 0.94 : 0.84)));
  const counter = prior ? Math.max(floor, Math.ceil((prior + ask) / 2)) : ask;
  return { ask, fee, prior, floor, counter, adjustment,demand };
}

export function ballot(l:League){
return hallOfFame(l,true).flatMap(x=>{
const p=x.p;if(!p.retired||p.retired>=l.season)return [];
const credit=Math.min(500,(p.international??[]).reduce((n,i)=>n+i.runs*.1+i.wickets*2,0));
let votes=0,year=p.retired;
for(;year<l.season&&votes<75;){
year++;
votes=Math.min(100,Math.round((x.points+credit)/40+roll(l.seed+p.id+year)*14+Math.min(10,year-p.retired)))
}
return [{p,votes,year}]
}).sort((a,b)=>b.votes-a.votes)
}
