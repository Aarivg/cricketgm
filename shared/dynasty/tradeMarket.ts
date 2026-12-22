import {availability} from './trades.ts'
import { direction,timelineFit } from './direction.ts';
import { happiness } from './morale.ts';
import { rights, starFloor } from './tradeValue.ts';
import { roll } from '../rng.ts';
import { ROLE_LABEL, ROLES, type Role } from '../types.ts';
import { autoSubs, isAvailable, overall } from './lineup.ts';
import { IDEAL, ratingValue, squadOf } from './owners.ts';
import { leagueRounds, playoffPlaces, standings } from './season.ts';
import { RuleError, projectedXI } from './league.ts';
import { impactSwap } from './match.ts';
import { completeRivalTrade, inbox, moved, reviewTrade, tradeBudget, tradeOpen } from './trades.ts';
import type { DPlayer, Fixture, League, TableRow, TradeInquiry, TradeOffer } from './types.ts';

const starters: Record<Role,number> = { BAT: 3, WK: 1, AR: 2, PACE: 3, SPIN: 1 };
const strength = (p: DPlayer) => overall(p) + p.form * .65;
const appearances = (p: DPlayer, year: number) => p.seasons.find(s => s.season === year)?.m ?? 0;

function plan(l: League, row: TableRow, cutoff: number, total: number, date: string) {
  const id = row.teamId, team = l.teams[id]!;
  const roster = squadOf(l,id).sort((a,b) => strength(b)-strength(a));
  const fit = roster.filter(p => isAvailable(p,date));
  const left = total - row.played;
  const {mode}=direction(l,id);
  const rebuild = mode==='Rebuild';
  const chase = !rebuild && row.points >= cutoff - 2;
  const youth = team.style === 'youth' || rebuild || mode==='Develop';
  const roles = new Map(ROLES.map(role => [role,fit.filter(p => p.role === role)]));
  const surplus = fit.filter(p => {
    if(availability(l,p)==='Protected')return false;
    if (moved(l,p.id) || roster.indexOf(p) < 5 || p.origin === 'prospect') return false;
    const regular = appearances(p,l.season) >= row.played * .65;
    // If no bench deal emerged, contenders can test the manager's resolve on
    // regulars outside the protected core. Their higher usage raises the price.
    const approach = id === l.userTeam && !l.inquiries?.length && row.played >= 6;
    if (regular && !approach && !happiness(l,p)?.request && !(rebuild && p.age >= 30 && p.contract!.until === l.season)) return false;
    if (youth && p.age <= 23 && p.contract!.until > l.season && overall(p) >= 73) return false;
    return roles.get(p.role)!.length > starters[p.role];
  }).map(p => {
    const usage = appearances(p,l.season) / Math.max(1,row.played);
    const ask = Math.max(starFloor(p), rights(p,l.season,left/total) * (.86 + .32 * usage - (happiness(l,p)?.request ? .06 : 0) + (p.age <= 24 && youth ? .14 : 0)));
    return { p, ask, usage };
  });

  function interest(p: DPlayer) {
    const group = roles.get(p.role)!;
    const target = starters[p.role];
    const injury = roster.find(q => q.role === p.role && q.injury && q.injury.left >= 2);
    const upgrade = strength(p) - (group[target - 1] ? strength(group[target - 1]!) : 65);
    const thin = group.length < IDEAL[p.role];
    const cover = !!injury && strength(p) >= (group[target] ? strength(group[target]!) : 62);
    const future = youth && p.age <= 25 && p.contract!.until > l.season;
    if (rebuild && !future && p.age >= 29) return null;
    if (!cover && !future && upgrade < 1 && (!thin || upgrade < -7)) return null;
    if (p.overseas && fit.filter(q => q.overseas && strength(q) > strength(p)).length >= l.rules.lineup.maxOverseas && !future) return null;
    const impact = Math.max(0,Math.min(10,upgrade));
    const score = impact + (cover ? 7 : 0) + (thin ? 3 : 0) + (future ? 5 : 0) + (chase && upgrade > 0 ? 2 : 0);
    const bid = timelineFit(mode,p,l.season) * rights(p,l.season,left/total) * (1 + score * .022 + (team.style === 'win-now' && upgrade > 0 ? .07 : 0));
    const role = ROLE_LABEL[p.role].toLowerCase();
    const position = (p.role === 'AR' ? 'an ' : 'a ') + role;
    const reason = cover ? p.name + ' could cover for injured ' + injury!.name + ' at ' + id + '.' :
      future ? 'At ' + p.age + ', ' + p.name + ' would give ' + id + ' ' + position + ' under contract through ' + p.contract!.until + '.' :
      upgrade > 0 ? p.name + ' could start for ' + id + (chase && row.played >= total/2 ? ' in the playoff chase.' : ' as ' + position + '.') :
      p.name + ' would give ' + id + ' another ' + role + '.';
    return { score, bid, reason };
  }
  return { id, surplus, interest, size: roster.length, overseas: roster.filter(p => p.overseas).length,
    purse: team.purse, funds: tradeBudget(l,id) };
}

type Plan = ReturnType<typeof plan>;
interface Candidate { club: string; limit: number; offer: TradeOffer; reason: string; score: number }

// The two clubs price each leg independently. Only proceed if their ranges overlap.
function shortlist(l: League, seller: Plan, buyer: Plan, key: string, options: Candidate[]) {
  const { min, max, maxOverseas } = l.rules.squad;
  const available = seller.surplus.filter(x => !l.inquiries?.some(q => q.give.includes(x.p.id) || q.get.includes(x.p.id)));
  for (const { p, ask, usage } of available) {
    const need = buyer.interest(p);
    if (!need) continue;
    for (const other of [null,...buyer.surplus]) {
      const q = other?.p;
      if (!q && (seller.size <= min || buyer.size >= max)) continue;
      if (q && (q.role === p.role || l.inquiries?.some(x => x.give.includes(q.id) || x.get.includes(q.id)))) continue;
      const os = Number(p.overseas) - Number(!!q?.overseas);
      const cap = p.contract!.salary - (q?.contract!.salary ?? 0);
      if (os + buyer.overseas > maxOverseas || seller.overseas - os > maxOverseas ||
          cap > buyer.purse || -cap > seller.purse) continue;
      const back = q && seller.interest(q);
      if (q && !back) continue;
      const floor = Math.max(-seller.funds, Math.ceil(ask - (back?.bid ?? 0)));
      const ceiling = Math.min(buyer.funds, Math.floor(need.bid - (other?.ask ?? 0)));
      if (ceiling < floor || (!q && floor <= 0)) continue;
      const price = floor <= 0 && ceiling >= 0 ? 0 : Math.round((floor + ceiling) / 2);
      const score = need.score + (back?.score ?? 0) * .65 + (1-usage) * 2 +
        roll(key + '|' + p.id + '|' + buyer.id + '|' + q?.id) * 4;
      const games = appearances(p,l.season);
      const context = games === 0 ? p.name + ' has yet to play for ' + seller.id + ' this season.' :
        p.name + ' has played ' + games + (games === 1 ? ' match' : ' matches') + ' for ' + seller.id + ' this season.';
      const reason = need.reason + ' ' + (back?.reason ?? context);
      // Keep the manager on the first side of every offer sent to the inbox.
      const reverse = buyer.id === l.userTeam;
      options.push({ club: reverse ? buyer.id : seller.id, limit: (reverse ? floor : -ceiling) || 0, reason, score, offer: reverse
        ? { partner: seller.id, give: q ? [q.id] : [], get: [p.id], cash: price || 0 }
        : { partner: buyer.id, give: [p.id], get: q ? [q.id] : [], cash: -price || 0 } });
    }
  }
}

function candidates(l: League, round: number, total: number, personal: boolean) {
  const rows = standings(Object.keys(l.teams),l.fixtures,l.rules);
  const cutoff = rows[playoffPlaces(l)-1]!.points;
  const date = l.fixtures.find(f => !f.result)!.date;
  const key = l.seed + '|trades|' + l.season + '|' + round;
  const clubs = rows.filter(({teamId}) => {
    if (teamId === l.userTeam) return personal;
    if (l.inquiries?.some(q => q.partner === teamId && (personal || q.status === 'pending'))) return false;
    const deals = (l.trades ?? []).filter(t => t.season === l.season && [t.club,t.partner].includes(teamId));
    return deals.length < 2 && !deals.some(t => t.date === date);
  }).map(row => plan(l,row,cutoff,total,date));
  const options: Candidate[] = [];
  for (const a of clubs) for (const b of clubs) {
    if (a.id === b.id || (personal && a.id !== l.userTeam && b.id !== l.userTeam)) continue;
    shortlist(l,a,b,key,options);
  }
  return options.sort((a,b) => b.score - a.score);
}

// Clubs will develop young players under contract. A short-term signing needs a
// realistic path into the XI or Impact Player group, particularly near the deadline.
function fits(l: League, id: string, give: string[], get: string[]) {
  if (!get.length || id === l.userTeam) return true;
  const p = l.players[get[0]!]!;
  if (p.age <= 25 && p.contract!.until > l.season) return true;
  const fixtures = l.fixtures.filter(f => !f.result && (f.home === id || f.away === id));
  const date = fixtures[0]!.date;
  const squad = [...squadOf(l,id).filter(q => !give.includes(q.id)),p];
  const { ids: xi } = projectedXI(l,id,date,squad);
  if (!xi.length) return false;
  if (xi.includes(p.id)) return true;
  if (fixtures.length <= 3 || p.contract!.salary > 2 * ratingValue(overall(p))) return false;
  const bench = autoSubs(squad,xi,l.rules,date);
  if (!bench.includes(p.id)) return false;
  if (p.contract!.until > l.season) return true;
  // An expiring player should be a first choice for the batting or bowling switch.
  const side = { teamId: id, xi: xi.map(x => l.players[x]!), subs: bench.map(x => l.players[x]!) };
  return impactSwap(side,'batter',l.rules)?.swap.in === p.id || impactSwap(side,'bowler',l.rules)?.swap.in === p.id;
}

function refresh(l: League, f: Fixture): League {
  if (!inbox(l).length) return l;
  const mine = [f.home,f.away].includes(l.userTeam);
  const inquiries = l.inquiries!.map((q): TradeInquiry => {
    if (q.status !== 'pending') return q;
    if ((mine && f.round >= q.deadline) || !tradeOpen(l,l.userTeam) || !tradeOpen(l,q.partner)) return { ...q, status: 'expired' };
    if ((mine || [f.home,f.away].includes(q.partner)) && reviewTrade(l,q).issue) return { ...q, status: 'withdrawn' };
    return q;
  });
  return { ...l, inquiries };
}

/** Match-driven so reloading, single matches and fast simulation see the same market. */
export function tradeMarket(played: League, f: Fixture): League {
  const l = refresh(played,f);
  const round = f.round, total = leagueRounds(l.fixtures);
  if (round < 4 || round > total-2) return l;
  const mine = [f.home,f.away].includes(l.userTeam);
  const middle = Math.ceil(total / 2);
  const timing = (window: string) => Number(roll(l.seed + '|' + l.season + '|calls|' + window) > .5);
  const followUp = !l.inquiries?.length && round === 6;
  const personal = mine && (followUp || [4 + timing('start'), middle + 1 + timing('middle'), total - 2 - timing('run-in')].includes(round));
  let next = l;
  if (personal && !inbox(l).length && !l.inquiries?.some(q => round - q.round < 3)) {
    for (const { offer, reason, limit } of candidates(l,round,total,true)) {
      if (offer.give.some(id=>l.protectedPlayers?.includes(id))) continue;
      if (!fits(l,offer.partner,offer.get,offer.give)) continue;
      const review = reviewTrade(l,offer);
      if (!review.ok) continue;
      const inquiry: TradeInquiry = { ...offer, limit, id: f.id, round, deadline: round + 2, reason, status: 'pending' };
      const proposed = { ...l, inquiries: [...(l.inquiries ?? []),inquiry] };
      if (reviewTrade(proposed,offer).issue) continue;
      next = proposed;
      break;
    }
  }
  if (round % 2 || l.fixtures.some(x => x.round === round && !x.result)) return next;
  // Fewer sellers early on. Interest builds as the playoff picture clears.
  const chance = .42 + .48 * round / total;
  if (roll(l.seed + '|window|' + l.season + '|' + round) > chance) return next;
  for (const { club, offer, reason } of candidates(next,round,total,false)) {
    if (!fits(next,club,offer.give,offer.get) || !fits(next,offer.partner,offer.get,offer.give)) continue;
    try { return completeRivalTrade(next,club,offer,reason); }
    catch (e) { if (!(e instanceof RuleError)) throw e; } // A club may lack a fit XI after the move.
  }
  return next;
}
