import { direction,timelineFit } from './direction.ts';
import { formatCr, isMoney } from '../money.ts';
import { nextFixture, RuleError } from './league.ts';
import { autoPick, isAvailable, overall } from './lineup.ts';
import { rights, starFloor } from './tradeValue.ts';
import { IDEAL, squadOf } from './owners.ts';
import type { DPlayer, League, TradeInquiry, TradeOffer } from './types.ts';

const games = (l: League, id: string) => l.fixtures.filter(f => f.stage === 'league' && (f.home === id || f.away === id));
export const tradeOpen = (l: League, id: string) => l.phase === 'season' && games(l,id).some(f => !f.result);
export const moved = (l: League, id: string) => l.players[id]?.contract?.via === 'free-agent' || l.trades?.some(t => t.season === l.season && Object.hasOwn(t.earned,id));
export const tradeBudget = (l: League, id: string) => id === l.userTeam ? l.career.budget :
  (l.trades ?? []).reduce((n,t) => t.season !== l.season ? n :
    t.partner === id ? n + t.cash : t.club === id ? n - t.cash : n, 1000);

export const inbox = (l: League) => (l.inquiries ?? []).filter(q => q.status === 'pending');

function samePackage(q: TradeInquiry, offer: TradeOffer) {
  const same = (a: string[], b: string[]) => a.length === b.length && a.every(id => b.includes(id));
  return q.partner === offer.partner && same(q.give,offer.give) && same(q.get,offer.get);
}

export function declineOffer(l: League, id: string): League {
  if (!inbox(l).some(q => q.id === id)) throw new RuleError('This offer has closed.');
  return { ...l, revision: l.revision + 1,
    inquiries: l.inquiries!.map(q => q.id === id ? { ...q, status: 'declined' } : q) };
}

const salary = (group: DPlayer[]) => group.reduce((n,p) => n + p.contract!.salary, 0);

export function tradeValue(l: League, p: DPlayer) {
  const schedule = games(l,p.contract!.teamId);
  const remaining = schedule.filter(f => !f.result).length / Math.max(1,schedule.length);
  return Math.round(rights(p,l.season,remaining));
}

function value(l: League, p: DPlayer, depth: DPlayer[], youth: boolean) {
  const fit = p.age <= 25 && youth ? 1.12 : 1;
  const need = depth.filter(q => q.role === p.role).length < IDEAL[p.role] ? 1.15 : 1;
  return tradeValue(l,p) * fit * need;
}

// A small cash adjustment is fine when another valuable player comes back.
export function tradeStatus(p:DPlayer){
if(p.mood?.request)return 'Available';
if(overall(p)>=86&&p.age<=31)return 'Cornerstone';
if(p.age<=23&&overall(p)>=72)return 'Prospect';
return p.age>=33?'Available':'Rotation'
}
function minimumReturn(l: League, leaving: DPlayer[], arriving: DPlayer[]) {
  if (!leaving.some(starFloor)) return -Infinity;
  const floor = leaving.reduce(
    (n, p) => n + Math.max(starFloor(p) || 0, tradeValue(l, p) * (tradeStatus(p) === 'Cornerstone' ? 1.12 : 1)),
    0,
  );
  return floor - arriving.reduce((n,p) => n + tradeValue(l,p),0);
}

function side(l: League, id: string, leaving: DPlayer[], joining: DPlayer[]) {
  const team = l.teams[id]!;
  const purse = team.purse + salary(leaving) - salary(joining);
  if (purse < 0) throw new RuleError(id + ' needs ' + formatCr(-purse) + ' more salary room. Include a player going the other way.');
  const depth = squadOf(l,id).filter(p => !leaving.includes(p));
  const squad = [...depth, ...joining];
  const { min, max, maxOverseas } = l.rules.squad;
  if (squad.length < min || squad.length > max) throw new RuleError(id + ' must keep ' + min + '–' + max + ' players. Try a swap.');
  if (squad.filter(p => p.overseas).length > maxOverseas) throw new RuleError(id + ' can have only ' + maxOverseas + ' overseas players.');
  const date = games(l,id).find(f => !f.result)!.date;
  if (!autoPick(squad,l.rules,date)) throw new RuleError(id + ' needs a fit, legal XI for its next game.');
  const reset = leaving.some(p => team.lineup?.includes(p.id));
  const subs = team.subs?.filter(x => !leaving.some(p => p.id === x)) ?? null;
  return { depth, reset, team: { ...team, purse, lineup: reset ? null : team.lineup, subs: reset ? null : subs } };
}

function evaluate(l: League, offer: TradeOffer, club: string) {
  const { partner, cash, give, get } = offer;
  try {
    if (partner === club || !Object.hasOwn(l.teams,club) || !Object.hasOwn(l.teams,partner)) throw new RuleError('Choose another franchise.');
    if (![partner,club].every(id => tradeOpen(l,id))) throw new RuleError('Both clubs must have a regular season match left.');
    if (typeof cash !== 'number' || !isMoney(Math.abs(cash))) throw new RuleError('Enter cash in whole lakhs.');
    const ids = [...give, ...get];
    if (!ids.length) throw new RuleError('Choose players to buy, sell or swap.');
    if (give.length > 2 || get.length > 2 || new Set(ids).size !== ids.length) throw new RuleError('Pick up to two different players from each side.');
    const date = nextFixture(l)!.date;
    const players = (list: string[], id: string) => list.map(key => {
      const p = l.players[key];
      if (p?.contract?.teamId !== id || p.retired) throw new RuleError('Check the current squads before trading.');
      if (moved(l,key)) throw new RuleError(p.name + ' already moved this season.');
      if (!isAvailable(p,date)) throw new RuleError(p.name + ' is unavailable.');
      return p;
    });
    const out = players(give,club), incoming = players(get,partner);
    const ours = side(l,club,out,incoming), theirs = side(l,partner,incoming,out);
    const share=offer.share??0,bonus=offer.bonus??0;
    if(!Number.isInteger(share)||Math.abs(share)>50||(share>0&&!out.length)||(share<0&&!incoming.length))throw new RuleError('Choose players for salary sharing.');
    if(!Number.isInteger(bonus)||bonus<0||bonus>300||(bonus&&(!incoming.length||!offer.clause)))throw new RuleError('Choose a player to receive and a valid bonus.');
    const retained=(share>0?out:incoming).reduce((n,p)=>n+Math.round(unpaid(l,p)*share/100),0);
    const credit=retained+Math.floor(bonus*(offer.clause==='title'?.07:offer.clause==='appearances'?.5:.35));
    const funds = tradeBudget(l,partner);
    const mode=direction(l,partner).mode;
    const price = (group: DPlayer[]) =>
      group.reduce(
        (n, p) =>
          n +
          (tradeStatus(p) === 'Prospect' && mode === 'Rebuild' ? 1.1 : tradeStatus(p) === 'Available' ? 0.96 : 1) *
            timelineFit(mode, p, l.season) *
            value(l, p, theirs.depth, theirs.team.style === 'youth'),
        0,
      );
    const ask = price(incoming), bid = price(out);
    // Rivals accept a close swap. Otherwise they quote the difference with a negotiating margin.
    const even = ask > 0 && bid > 0 && Math.abs(ask-bid) <= ask * .10;
    const quote = even ? 0 : Math.round(ask * 1.05 - bid * .95);
    // Honour a live bid even if form has changed since the phone call.
    const pending = club === l.userTeam && inbox(l).find(q => samePackage(q,offer));
    const minimum = minimumReturn(l,incoming,out);
    const maximum = -minimumReturn(l,out,incoming);
    const counter = Math.max(-funds,minimum,Math.round((pending ? pending.limit : quote)-credit));
    if (maximum < -funds) throw new RuleError(partner + ' cannot cover the star price. Ask for a player in return.');
    if (!get.length && !funds) throw new RuleError(partner + ' has no cash left. Try a swap.');
    const issue = cash+bonus > tradeBudget(l,club) ? 'Your club cannot afford this fee.' :
      cash > maximum ? 'Too little in return for a star. Request more cash or a stronger player.' :
      cash < minimum ? 'A star needs better terms. Add cash or a stronger player.' :
      cash < -funds || (club === l.userTeam && cash < counter) ? partner + ' wants different terms.' :
      !give.length && cash <= 0 ? 'A purchase needs a fee.' :
      !get.length && cash >= 0 ? 'Choose a player in return or receive a fee.' : '';
    return { ok: true as const, ours, theirs, date, counter, issue, out, incoming };
  } catch (e) {
    if (e instanceof RuleError) return { ok: false as const, issue: e.message };
    throw e;
  }
}

function unpaid(l:League,p:DPlayer){
 const schedule=games(l,p.contract!.teamId);
 return p.contract!.salary-Math.round(p.contract!.salary*schedule.filter(f=>f.result).length/schedule.length);
}
export function reviewTrade(l: League, offer: TradeOffer) {
  return evaluate(l,offer,l.userTeam);
}

export function completeTrade(l: League, offer: TradeOffer, inquiryId?: string): League {
  const inquiry = inbox(l).find(q => q.id === inquiryId);
  if (inquiryId && inquiry?.partner !== offer.partner) throw new RuleError('This offer has closed.');
  return settle(l,l.userTeam,offer,inquiry && samePackage(inquiry,offer) ? inquiry.reason : undefined);
}

// Both front offices have priced this deal. Neither can act on behalf of the manager.
export function completeRivalTrade(l: League, club: string, offer: TradeOffer, reason: string) {
  if (club === l.userTeam || offer.partner === l.userTeam) throw new RuleError('Your approval is required.');
  return settle(l,club,offer,reason);
}

function settle(l: League, club: string, offer: TradeOffer, reason?: string): League {
  const deal = evaluate(l,offer,club);
  if (!deal.ok || deal.issue) throw new RuleError(deal.issue);
  const { partner, cash, give, get } = offer;
  const { season, userTeam } = l;
  const bonus=offer.bonus??0;
  const players = { ...l.players }, transactions = [...l.transactions];
  const earned: Record<string,number> = {};
  for (const p of [...deal.out,...deal.incoming]) {
    const c = p.contract!, teamId = c.teamId === club ? partner : club;
    const schedule = games(l,c.teamId);
    earned[p.id] = Math.round(c.salary * schedule.filter(f => f.result).length / schedule.length);
    const share=offer.share??0;
    if(share>0?give.includes(p.id):get.includes(p.id))earned[p.id]!+=Math.round(unpaid(l,p)*Math.abs(share)/100);
    players[p.id] = { ...p, contract: { ...c, teamId, since: season, via: 'transfer' } };
    transactions.push({ season, teamId, playerId: p.id, type: 'transferred', amount: c.salary, note: 'From ' + c.teamId + ' · ' + deal.date });
  }
  const result: League = { ...l, revision: l.revision + 1, players, transactions,
    teams: { ...l.teams, [club]: deal.ours.team, [partner]: deal.theirs.team },
    inquiries: l.inquiries?.map(q => {
      if (q.status !== 'pending') return q;
      if (club === userTeam && samePackage(q,offer)) return { ...q, status: 'accepted' };
      if (partner === q.partner || club === q.partner || q.give.some(id => give.includes(id)) ||
          (club === userTeam && q.cash > l.career.budget - cash)) return { ...q, status: 'withdrawn' };
      return q;
    }),
    career: club !== userTeam ? l.career : { ...l.career, budget: l.career.budget - cash-bonus, spent: l.career.spent + Math.max(0,cash)+bonus,
      tradeBlock: l.career.tradeBlock?.filter(id => !give.includes(id)) },
    trades: [...(l.trades ?? []), {share:offer.share,bonus:offer.bonus,clause:offer.clause, club, partner, give: [...give], get: [...get], cash, season, date: deal.date, earned, reason }] };
  // Even a separate purchase may use the cap or squad slot needed by an open offer.
  if (club === userTeam && inbox(result).length) {
    result.inquiries = result.inquiries!.map(q => q.status === 'pending' && reviewTrade(result,q).issue
      ? { ...q, status: 'withdrawn' } : q);
  }
  return result;
}

export type DealType = 'Buy' | 'Sell' | 'Swap';
export function findTrade(l: League, kind: DealType): TradeOffer | null {
  if (!tradeOpen(l,l.userTeam)) return null;
  const date = nextFixture(l)!.date;
  const eligible = (p: DPlayer) => !moved(l,p.id) && isAvailable(p,date);
  const squad = squadOf(l,l.userTeam);
  const { min, max } = l.rules.squad;
  if ((kind === 'Buy' && squad.length >= max) || (kind === 'Sell' && squad.length <= min)) return null;
  const ours = squad.filter(p=>eligible(p)&&!l.protectedPlayers?.includes(p.id)).sort((a,b) => overall(a)-overall(b));
  for (const partner of Object.keys(l.teams)) {
    if (partner === l.userTeam || !tradeOpen(l,partner)) continue;
    const other = squadOf(l,partner);
    if ((kind === 'Buy' && other.length <= min) || (kind === 'Sell' && other.length >= max)) continue;
    const rivals = other.filter(eligible).sort((a,b) => overall(b)-overall(a));
    for (const target of kind === 'Sell' ? [null] : rivals) {
      const offers = kind === 'Buy' ? [null] : target ?
        [...ours].sort((a,b) => Math.abs(overall(target)-overall(a))-Math.abs(overall(target)-overall(b))) : ours;
      for (const p of offers) {
        const delta = (target?.contract!.salary ?? 0) - (p?.contract!.salary ?? 0);
        if (delta > l.teams[l.userTeam]!.purse || -delta > l.teams[partner]!.purse) continue;
        const draft = { partner, give: p ? [p.id] : [], get: target ? [target.id] : [], cash: 0 };
        const review = reviewTrade(l,draft);
        if (review.ok && review.counter <= l.career.budget && (kind !== 'Swap' || review.counter === 0) &&
            !reviewTrade(l,{ ...draft, cash:review.counter }).issue)
          return { ...draft, cash: review.counter };
      }
    }
  }
  return null;
}

/** Collect sale bids using the same roster, eligibility and cash checks as a negotiated trade. */
export function cashBids(l: League, give: string[]): TradeOffer[] {
  if (!give.length || !tradeOpen(l,l.userTeam)) return [];
  return Object.keys(l.teams).flatMap(partner => {
    if (partner === l.userTeam || !tradeOpen(l,partner)) return [];
    const terms = reviewTrade(l,{partner,give,get:[],cash:0});
    if (!terms.ok || terms.counter >= 0) return [];
    const bid = {partner,give,get:[],cash:terms.counter};
    return reviewTrade(l,bid).issue ? [] : [bid];
  }).sort((a,b) => a.cash-b.cash);
}

/** A circular exchange posts one ledger entry per player so wages follow
 * appearances and no intermediate roster needs a spare squad slot. */
export function cycle(l:League,ids:string[],bonus=0,force=false,share=0):League{
 const season=l.season,date=nextFixture(l)?.date;
 const players={...l.players},teams={...l.teams},transactions=[...l.transactions],trades=[...l.trades??[]];
 const group=ids.map(id=>players[id]!);
 const clubs=group.map(p=>p?.contract?.teamId??'');
 if (
   !date ||
   ids.length !== (force ? 2 : 3) ||
   !clubs.every((id) => tradeOpen(l, id)) ||
   clubs[0] !== l.userTeam ||
   new Set(clubs).size !== clubs.length ||
   ![0, 25, 50].includes(share) ||
   ![0, 50].includes(bonus)
 )
   throw new RuleError('Select one contracted player from each club.');
 if(group.some(p=>moved(l,p.id)||!isAvailable(p,date)))throw new RuleError('Players must be available and not traded this season.');
 const subsidy=Math.round(unpaid(l,group[0]!)*share/100);
 const fees=group.map((p,i)=>{
  const incoming=group[(i+ids.length-1)%ids.length]!,club=clubs[i]!;
  const checked=side(l,club,[p],[incoming]);
  teams[club]=checked.team;
  if(force)return 0;
  const margin=tradeValue(l,p)-tradeValue(l,incoming);
  if(i===0&&margin>Math.max(100,.2*tradeValue(l,p)))throw new RuleError('Your return is too low. Ask for a stronger player.');
  if(!i)return 0;
  return Math.max(
    0,
    Math.ceil(
      Math.max(
        minimumReturn(l, [p], [incoming]),
        margin * 0.98 + (incoming.contract!.salary - p.contract!.salary) * 0.15,
      ) - (i === 1 ? subsidy : 0),
    ),
  );
 });
 const cash=fees.reduce((a,b)=>a+b,bonus);
 if(cash>l.career.budget)throw new RuleError('The other clubs need ₹'+cash+' lakh. Improve your package.');
 group.forEach((p,i)=>{
  const from=clubs[i]!,to=clubs[(i+1)%ids.length]!,c=p.contract!;
  const schedule=games(l,from);
  const earned={[p.id]:Math.round(c.salary*schedule.filter(f=>f.result).length/schedule.length)};
  if(i===0)earned[p.id]!+=subsidy;
  const receiving=to===l.userTeam;
  const partner=receiving?from:to;
  trades.push({
    share: i === 0 ? share : 0,
    club: receiving ? to : from,
    partner,
    season,
    date,
    earned,
    give: receiving ? [] : [p.id],
    get: receiving ? [p.id] : [],
    cash: receiving ? fees[i]! : i === 0 ? fees[1]! : 0,
    reason: force ? 'Commissioner swap' : 'Three-team exchange',
  });
  players[p.id]={...p,contract:{...c,teamId:to,via:'transfer',since:season}};
  transactions.push({type:'transferred',playerId:p.id,teamId:to,season,amount:c.salary,note:'From '+from+' · '+date});
 });
 return {...l,revision:l.revision+1,players,teams,trades,transactions,inquiries:l.inquiries?.map(q=>q.status==='pending'?{...q,status:'withdrawn' as const}:q),
 career:{...l.career,budget:l.career.budget-cash,spent:l.career.spent+cash,playoffEscrow:(l.career.playoffEscrow??0)+bonus,tradeBlock:l.career.tradeBlock?.filter(id=>!ids.includes(id))}};
}
