import { scoutingRange } from './potential.ts';
import { scarcityPremium, scoutingEdge, upgrade } from './auctionMarket.ts';
import { direction,timelineFit } from './direction.ts';
/** How AI owners value players, decide who to keep, and explain themselves. Same rules and money as the user. */
import { circuitForm } from './development.ts';
import { strategy } from './market.ts';
import { RECALL_SET, leadingBid, canMatch } from '../engine.ts';
import { roll } from '../rng.ts';
import type { AuctionState, LotResult, Role, TeamId } from '../types.ts';
import { ROLES, ROLE_LABEL, ROLE_PLURAL } from '../types.ts';
import { overall } from './lineup.ts';
import { isBowler } from './rules.ts';
import type { DynastyRules } from './rules.ts';
import type { DPlayer, League, StyleId } from './types.ts';

/** Squad shape owners aim for, out of 22 or so. */
export const IDEAL: Record<Role, number> = { BAT: 6, WK: 3, AR: 5, PACE: 6, SPIN: 3 };
const STARTERS: Record<Role, number> = { BAT: 4, WK: 2, AR: 2, PACE: 3, SPIN: 1 };

/** Plain market value of a rating, in lakhs, before supply, demand or taste. */
export function ratingValue(ovr: number): number {
  return 30 + 900 * Math.pow(Math.max(0, ovr - 60) / 25, 2.3);
}

/**
 * The room's price for a rating, in lakhs. Cheap below the middle, climbing fast through it, and levelling off at the top,
 * so a star costs many times a squad player. `mid` is the rating worth half of `topLakh`.
 */
export const marketPrice = (ovr: number, mid: number, r: DynastyRules): number =>
  30 + r.pricing.topLakh / (1 + Math.exp((mid - ovr) / r.pricing.steepness));

/** IPL stars can draw competing offers above the ordinary ceiling. */
export function bidCeiling(ovr: number, r: DynastyRules): number {
  const g = r.pricing;
  if (!r.ipl) return g.ceilingLakh;
  const premium = clamp((ovr - g.warFromRating + 1) / 8, 0, 1);
  return g.ceilingLakh + Math.max(0, g.topLakh - g.ceilingLakh) * premium;
}

/** How much one owner likes a player relative to the market, with the reasons. */
export function taste(p: DPlayer, style: DynastyRules['styles'][StyleId], r: DynastyRules): { worth: number; why: string[] } {
  const why: string[] = [];
  let ovr = overall(p) + p.form * r.match.formWeight * style.form;
  const upside = Math.max(0, p.potential - Math.max(p.bat, p.bowl));
  if (style.youth > 0.02 && p.age <= 24) ovr += Math.min(5, upside * 0.3);
  let k = Math.exp(style.youth * (style.peakAge - p.age) * (p.age > style.peakAge ? 1 : 0.5));
  if (p.age >= 35) k *= 0.86; else if (p.age >= 33) k *= 0.93;
  if (p.age <= 24 && upside >= 4 && style.youth > 0.02) why.push(`${p.age} with room to grow`);
  if (p.form >= 3 && style.form >= 1) why.push('in form');
  if (p.form <= -3) why.push('poor recent form');
  return { worth: ratingValue(ovr) * k * style.spend, why };
}

interface View { wants: number; squad: DPlayer[]; purse: number; places: number; osLeft: number }
function viewOf(l: League, s: AuctionState, teamId: TeamId, beforeLot: number, base: readonly DPlayer[]): View {
  const t = s.teams[teamId]!;
  const won = s.history.filter((h) => h.teamId === teamId && h.lotIndex < beforeLot);
  const squad = [...base, ...won.map((h) => l.players[h.playerId]!)];
  const later = t.bought.length - won.length;
  const refund = s.history.filter((h) => h.teamId === teamId && h.lotIndex >= beforeLot).reduce((n, h) => n + h.price!, 0);
  const places = s.limits.maxSquad - t.squadCount + later;
  return {
    squad, purse: t.purse + refund, places, wants: Math.max(0, Math.min(places, 23 - squad.length)),
    osLeft: s.limits.maxOverseas - squad.filter((p) => p.overseas).length,
  };
}
export const squadOf = (l: League, teamId: TeamId): DPlayer[] => Object.values(l.players).filter((p) => p.contract?.teamId === teamId);

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** One owner's timing for this auction: house default, bent by style and a seeded nudge so no two teams move together. */
export interface Pace { spots: number; purse: number; from: number; to: number; reach: number }
export function paceOf(r: DynastyRules, style: StyleId, openSpots: number, key: string): Pace {
  const g = r.pacing, lean = g.byStyle[style];
  const nudge = (what: string) => (roll(`${key}|pace|${what}`) - 0.5) * 2 * g.spread;
  // A full hold needs enough open places. Smaller gaps hold one back; with one or two places only the shortlist restrains them.
  const base = openSpots >= g.holdFromOpenSpots ? Math.max(g.holdSpots, g.holdSpots + lean.spots + (openSpots >= 12 ? 2 : 0)) : openSpots >= 3 ? Math.min(1, g.holdSpots) : 0;
  const from = clamp(g.releaseFrom + lean.release + nudge('from'), 0.2, 0.85);
  return {
    spots: Math.min(base, openSpots - 1), purse: clamp(g.holdPurse + lean.purse + nudge('purse') * 0.8, 0, 0.6),
    from, to: clamp(g.releaseTo + nudge('to') * 0.5, from + 0.1, 1), reach: Math.max(1, g.shortlistPerSpot + lean.reach + nudge('reach') * 3),
  };
}

export interface Valuation { limit: number; why: string[] }
/** Where a team stands on the lot in front of it. Exposed for tests and the pacing report. */
export interface Plan { progress: number; holdSpots: number; holdPurse: number; shortlist: string[]; rank: number; lastOption: boolean; bestForGap: boolean }

/**
 * Builds the owners' valuation for one auction. `humans` are teams whose plans nobody can count on.
 * Needs, supply, money and shortlists are read fresh on every lot.
 * First the plan decides whether a player is worth a place now; only then does the price limit apply.
 */
/**
 * Does this squad have a use for him? A role below its ideal size, or someone in that role he would replace, or a squad not yet at 23.
 * The accelerated round sells to any team for which this is true and that has a place and the money.
 */
export function squadNeeds(squad: readonly DPlayer[], p: DPlayer, ratingOf: (q: DPlayer) => number = overall): boolean {
  const same = squad.filter((q) => q.role === p.role).map(ratingOf);
  return same.length < IDEAL[p.role] || same.some((x) => x < ratingOf(p) - 1) || squad.length < 23;
}

export function ownerValuation(l: League, humans: () => readonly TeamId[] = () => [l.userTeam]): ((s: AuctionState, teamId: TeamId) => Valuation) & { plan(s: AuctionState, teamId: TeamId): Plan } {
  const r = l.rules;
  const strategies = new Map(Object.keys(l.teams).map(id => [id,strategy(l,id)]));
  const human = (id: TeamId) => humans().includes(id);
  let cacheLot = '';
  let heat = 1;
  /** The rating worth half the top price in this auction. Fixed from the opening pool and purses. */
  let mid: number | null = null;
  let left: DPlayer[] = [];
  /** Overseas players still to come, best first, and how many overseas places rival owners have for them. */
  let overseasLeft: string[] = [];
  let slots = 0;
  const priorityRating = r.ipl ? Math.min(75,r.pricing.qualityRating) : r.pricing.qualityRating;
  // Prefer a full season and recent output within an OVR band.
  function overseasScore(p:DPlayer) {
    return rated.get(p.id)! + (r.ipl ? clamp(report(p).form*.2 + report(p).upside*.1 - (p.availableAfter ? .4 : 0),-.49,.49) : 0);
  }
  function protectsPlace(v:View,p:DPlayer) {
    return r.ipl && !p.overseas && v.places<=v.osLeft && tight===1 &&
      overseasLeft.some(id=>rated.get(id)!>=priorityRating && l.players[id]!.basePrice<=v.purse && rated.get(id)!>rated.get(p.id)!);
  }
  let tight = 0;
  /** Stars still to come that each owner is saving for. */
  let waiting = new Map<TeamId, DPlayer[]>();
  const courting = new Map<string, TeamId[]>();
  /** Stars each owner has been saving for. When one comes up, that owner may spend most of what it kept back. */
  const planned = new Map<string, Set<TeamId>>();
  const backup = new Map<TeamId, { player: DPlayer; index:number }>();
  const firstChoice = new Map<TeamId, { player: DPlayer; index: number }>();
  /** How each owner's money per open place compared with the room's when the auction opened. Fixed, so a star costs the same early or late. */
  const richAtOpen = new Map<TeamId, number>();
  /** This auction's bidding war, if it has one: the player, and what each of the two owners in it will go to. */
  let war: { playerId: string; limits: Map<TeamId, number> } | null = null;
  let views = new Map<TeamId, View>();
  const base = new Map(Object.keys(l.teams).map((id) => [id, squadOf(l, id)]));
  const rated = new Map(Object.values(l.players).map((p) => [p.id, overall(p)]));
  const active = Object.values(l.players).filter((p) => p.retired === null).map((p) => rated.get(p.id)!).sort((a, b) => b - a);
  /** Anyone below this is filler: there will always be someone as good for the minimum price. */
  const replacement = active[Math.min(active.length, r.pacing.replacementRank) - 1] ?? 60;
  const cache = new Map<TeamId, Valuation>();
  const plans = new Map<TeamId, Plan>();
  // Fixed for the whole auction: how each owner sees each player, its timing, and how its options are spread over the sets.
  const reports = new Map<string,ReturnType<typeof scoutingEdge>>();
  function report(p:DPlayer) {
    let result=reports.get(p.id);
    if (!result) reports.set(p.id,result=scoutingEdge(l,p));
    return result;
  }
  const eye = new Map<TeamId, Map<string, number>>();
  const paces = new Map<TeamId, Pace>();
  let setAt: number[] = [];
  const supply = new Map<TeamId, number[]>();

  /** A player's rating through one owner's eyes: taste for age, potential and form on top of plain ability. */
  function seen(teamId: TeamId, p: DPlayer): number {
    let m = eye.get(teamId);
    if (!m) eye.set(teamId, (m = new Map()));
    let x = m.get(p.id);
    if (x === undefined) {
      const style = r.styles[l.teams[teamId]!.style];
      if (r.ipl) {
        const {form,upside} = report(p);
        const window=l.history.length?direction(l,teamId).mode:'Compete';
        const adjustment=window==='Rebuild'?(p.age<=24?1.6:p.age>31?-2:0):window==='Contend'&&p.age>=25&&p.age<=32?.8:0;
        x = adjustment+(p.partner===teamId?2:0)+scoutingRange(l,p,teamId).estimate + form*style.form + upside*(style.youth>.02 ? 1.25 : .75)
          + clamp(p.form*r.match.formWeight*style.form,-.6,.6);
      } else {
        const { worth } = taste(p, style, r);
        x = 60 + 25 * Math.pow(Math.max(0, worth / style.spend - 30) / 900, 1 / 2.3); // back from value to the rating scale
      }
      if (p.domestic?.length) x += circuitForm(p.domestic) * (style.youth > 0 ? 1.4 : .7);
      m.set(p.id, x);
    }
    return x;
  }
  /** How much a player helps this squad, in rating points. Zero or less means redundant. */
  function fit(teamId: TeamId, p: DPlayer, squad: readonly DPlayer[], osLeft: number): number {
    const g0 = r.pricing;
    if (p.overseas && osLeft <= 0) return -99;
    const same = squad.filter((q) => q.role === p.role).map((q) => rated.get(q.id)!).sort((a, b) => b - a);
    const x = seen(teamId, p), gap = IDEAL[p.role] - same.length;
    const bar = same[STARTERS[p.role] - 1] ?? 0;
    const thin = same.length < STARTERS[p.role] + 1;
    const better = bar ? clamp(x - bar, -6, 10) : 8;
    let f = (x - replacement) + (gap >= 2 ? 5 : gap === 1 ? 3 : gap === 0 ? -2 : -5) + better * 0.6 + (thin ? 3 : 0);
    if (gap <= 0 && x <= bar + 1) {
      // Covered already, and he would not start. He is still worth a place if he is a clear upgrade on the bench in that role.
      const bench = same.slice(STARTERS[p.role]);
      const worst = bench.length ? bench[bench.length - 1]! : Infinity;
      f = x >= worst + g0.depthUpgrade ? Math.min(f, 1 + (x - worst - g0.depthUpgrade) * 0.4) : Math.min(f, -1);
    }
    if (p.overseas && osLeft <= 2 && x < bar + 2) f -= 4;
    // A domestic reserve can fill a thin squad even without displacing a starter.
    if (!r.ipl && !p.overseas && rated.get(p.id)! >= g0.recallBuyFrom &&
        rated.get(p.id)! < priorityRating && squadNeeds(squad,p)) f = Math.max(f, 0.1);
    return f;
  }

  function refresh(s: AuctionState): void {
    const lot = s.lot!, tag = `${lot.id}|${s.history.length}`;
    if (tag === cacheLot) return;
    cacheLot = tag;
    cache.clear(); plans.clear();
    left = s.order.slice(lot.index).map((o) => l.players[o.playerId]!);
    views = new Map(Object.keys(s.teams).map((id) => [id, viewOf(l, s, id, lot.index, base.get(id)!)]));
    mid ??= openingMid(s);
    // Afterwards prices drift with the room: up if money is chasing too few players, down once it has been spent.
    // The room's mood is set from the auction as it opened and held: a star costs the same whether he comes first or last,
    // and the same after a reload part-way through.
    if (!richAtOpen.size) atOpening(s);
    // Overseas places are the scarcest thing in the room, so owners count them against the good players still to come.
    const os = left.filter((p) => p.overseas).sort((a, b) => overseasScore(b) - overseasScore(a) || (a.id < b.id ? -1 : 1));
    overseasLeft = os.map((p) => p.id);
    slots = 0;
    const wanted = os.filter((p) => rated.get(p.id)! >= priorityRating), good = wanted.length;
    // A place only counts with the money to open the bidding behind it.
    const dearest = Math.max(r.squad.minFillCostLakh, 1, ...wanted.map((p) => p.basePrice));
    for (const [id, v] of views) if (!human(id)) slots += Math.max(0, Math.min(v.osLeft, v.places, Math.floor(v.purse / dearest)));
    // With barely enough places to go round, every one of them counts.
    tight = !slots ? 0 : good >= slots - 2 ? 1 : good / slots;
    waiting = new Map();
    const stars = lot.setId === RECALL_SET ? [] : left.slice(1).filter((p) => rated.get(p.id)! >= r.pricing.qualityRating && shineOf(p) >= 0.5);
    for (const p of stars.slice(0, 12)) {
      let names = r.pricing.waitingTeams;
      for (const id of suitors(s, p)) {
        const v = views.get(id)!, has = waiting.get(id) ?? [];
        if (names <= 0) break;
        if (human(id)) continue;
        const kept = has.reduce((n, q) => n + hold(q), 0), osKept = has.filter((q) => q.overseas).length;
        if (v.places <= has.length || (p.overseas && v.osLeft <= osKept) || v.purse - kept < hold(p) * 0.6) continue;
        waiting.set(id, [...has, p]); names--;
      }
    }
    if (setAt.length !== s.order.length) {
      let n = -1, last = '';
      const raw = s.order.map((o) => { if (o.setId !== last) { last = o.setId; n++; } return n; });
      setAt = raw.map((x) => x / Math.max(1, n));
    }
  }

  /** Who sets out to buy a star, in order: decided once per auction from opening purses, seeded, so plans hold steady. */
  function suitors(s: AuctionState, p: DPlayer): TeamId[] {
    let x = courting.get(p.id);
    if (!x) courting.set(p.id, (x = [...base.keys()]
      .map((id) => ({ id, pull: l.teams[id]!.purse * (0.7 + 0.6 * roll(`${s.seed}|${id}|${p.id}|wait`)) })).sort((a, b) => b.pull - a.pull || (a.id < b.id ? -1 : 1)).map((y) => y.id)));
    return x;
  }
  const shineOf = (p: DPlayer) => 1 / (1 + Math.exp((mid! - rated.get(p.id)!) / r.pricing.steepness));
  const hold = (p: DPlayer) => marketPrice(rated.get(p.id)!, mid!, r) * r.pricing.waitingShare;
  /** What the players likely to be bought would cost at these prices: the best who fit the places and overseas places open. */
  function costOf(pool: readonly DPlayer[], room: Map<TeamId, View>, at: number): number {
    let places = 0, os = 0, sum = 0;
    for (const v of room.values()) { places += v.wants; os += Math.max(0, Math.min(v.osLeft, v.places)); }
    for (const p of [...pool].sort((a, b) => rated.get(b.id)! - rated.get(a.id)!)) {
      if (places <= 0) break;
      if (p.overseas && os <= 0) continue;
      places--; if (p.overseas) os--;
      sum += marketPrice(rated.get(p.id)!, at, r) - 30;
    }
    return sum;
  }
  /** Sets the price curve once per auction so that buying the best available players would use up the room's money. */
  /** Every team as it stood before the first lot, whenever the owners are asked. */
  function openingRoom(s: AuctionState): Map<TeamId, View> {
    return new Map([...base].filter(([id]) => s.teams[id]).map(([id, squad]) => {
      const places = s.limits.maxSquad - squad.length;
      return [id, { squad, purse: l.teams[id]!.purse, places, wants: Math.max(0, Math.min(places, 23 - squad.length)), osLeft: s.limits.maxOverseas - squad.filter((p) => p.overseas).length }];
    }));
  }
  /** How bold the room is, how rich each owner is against it, and which stars each owner plans for: all from the opening. */
  function atOpening(s: AuctionState): void {
    const pool = s.order.filter((o) => o.setId !== RECALL_SET).map((o) => l.players[o.playerId]!);
    const room = openingRoom(s);
    let money = 0, places = 0;
    for (const v of room.values()) { money += Math.max(0, v.purse - v.wants * r.squad.minFillCostLakh); places += v.wants; }
    const per = Math.max(1, money / Math.max(1, places));
    heat = clamp(Math.pow(money / Math.max(1, costOf(pool, room, mid!)), 0.8), 0.75, 1.15);
    for (const [id, v] of room) richAtOpen.set(id, clamp(Math.pow(Math.max(0, v.purse - v.wants * r.squad.minFillCostLakh) / Math.max(1, v.wants) / per, 0.35), 0.75, 1.3));
    // Now and then two owners fall for the same superstar and go far past his usual price.
    const g = r.pricing, roll0 = (k: string) => roll(`${s.seed}|war|${k}`);
    const best = Math.max(...pool.map((p) => rated.get(p.id)!));
    const supers = best >= g.warFromRating ? pool.filter((p) => rated.get(p.id)! === best) : [];
    if (supers.length && roll0('happens') < g.warChance) {
      const target = supers[Math.floor(roll0('who') * supers.length)]!;
      const able = [...room].filter(([id, v]) => !human(id) && v.places > 0 && (!target.overseas || v.osLeft > 0)
        && v.purse - v.wants * r.squad.minFillCostLakh * 1.5 >= g.warToLakh).map(([id]) => id)
        .sort((a, b) => roll0(`team|${a}`) - roll0(`team|${b}`) || (a < b ? -1 : 1));
      if (able.length >= 2) war = { playerId: target.id, limits: new Map(able.slice(0, 2).map((id) => [id, Math.round((g.warFromLakh + (g.warToLakh - g.warFromLakh) * roll0(`limit|${id}`)) / 5) * 5])) };
    }
    if (r.ipl) for (const [id,v] of room) {
      const policy = strategies.get(id)!;
      const priority = (p:DPlayer) => seen(id,p) * Math.sqrt(policy.fit(p)) + Math.max(0, STARTERS[p.role] - v.squad.filter(q => q.role === p.role).length) * 2;
      const ranked = pool.filter(p => (!p.overseas || v.osLeft) && v.purse >= hold(p))
        .map(player => ({player, score:priority(player)})).sort((a,b) => b.score - a.score);
      const top = ranked[0]?.player;
      if (!top) continue;
      const index = pool.indexOf(top);
      firstChoice.set(id,{player:top,index});
      const second = ranked.find(x => x.player.role === top.role && pool.indexOf(x.player) > index)?.player;
      if (second) backup.set(id,{player:second,index:pool.indexOf(second)});
    }
    const plans = new Map<TeamId, DPlayer[]>();
    for (const p of pool.filter((q) => rated.get(q.id)! >= r.pricing.qualityRating && shineOf(q) >= 0.5)) {
      let names = r.pricing.waitingTeams;
      for (const id of suitors(s, p)) {
        const v = room.get(id)!, has = plans.get(id) ?? [];
        if (names <= 0) break;
        if (human(id)) continue;
        const kept = has.reduce((n, q) => n + hold(q), 0), osKept = has.filter((q) => q.overseas).length;
        if (v.places <= has.length || (p.overseas && v.osLeft <= osKept) || v.purse - kept < hold(p) * 0.6) continue;
        if (!r.ipl && !has.length && l.teams[id]!.style === 'stars') firstChoice.set(id, { player: p, index: pool.indexOf(p) });
        plans.set(id, [...has, p]); names--;
        let who = planned.get(p.id);
        if (!who) planned.set(p.id, (who = new Set()));
        who.add(id);
      }
    }
  }
  function openingMid(s: AuctionState): number {
    const pool = s.order.filter((o) => o.setId !== RECALL_SET).map((o) => l.players[o.playerId]!); // the same curve if opened mid-way
    const room = openingRoom(s);
    let money = 0;
    for (const v of room.values()) money += Math.max(0, v.purse - v.wants * r.squad.minFillCostLakh);
    let lo = r.pricing.midFrom, hi = r.pricing.midTo;
    // Price the quality actually available for the room's legal slots.
    // In a thin mini auction, retained squads compete for fewer replacements.
    const mega=l.auction?.kind==='mega';
    // When the available players at ordinary prices cannot absorb the money
    // in the room, teams compete harder for the same limited supply.
    const shortfall = r.ipl && mega && money > 0
      ? clamp(1 - costOf(pool,room,lo) / money, 0, 1) : 0;
    const target = r.ipl ? (mega ? .67 + .4 * shortfall : 1.55) : r.pricing.spendTarget;
    // As older stars retire, a fixed rating floor can strand a growing purse.
    // Let the same supply calculation price the best players still available.
    if (r.ipl && l.season > 2027) lo -= 14;
    for (let i = 0; i < 30; i++) {
      const m = (lo + hi) / 2;
      if (costOf(pool, room, m) > money * target) lo = m;
      else hi = m;
    }
    return (lo + hi) / 2;
  }

  /** How far through its auction a team is: half by sets called, half by how much of its useful supply has gone. */
  function progressOf(s: AuctionState, teamId: TeamId): number {
    if (s.lot!.setId === RECALL_SET) return 1; // the accelerated round: nothing left to wait for
    let rest = supply.get(teamId);
    if (!rest) {
      const squad = base.get(teamId)!, os = s.limits.maxOverseas - squad.filter((p) => p.overseas).length;
      const help = s.order.map((o) => Math.max(0, fit(teamId, l.players[o.playerId]!, squad, os)));
      rest = new Array<number>(help.length + 1).fill(0);
      for (let i = help.length - 1; i >= 0; i--) rest[i] = rest[i + 1]! + help[i]!;
      supply.set(teamId, rest);
    }
    const at = s.lot!.index;
    // Whichever is further on: sets called, or the help this squad could get from the players still to come.
    // With the best players called first, the second runs well ahead of the first, and owners stop waiting for nothing.
    return Math.max(setAt[at]!, rest[0] ? 1 - rest[at]! / rest[0] : 1);
  }

  function plan(s: AuctionState, teamId: TeamId): Plan {
    refresh(s);
    const hit = plans.get(teamId);
    if (hit) return hit;
    const v = views.get(teamId)!, squad0 = base.get(teamId)!;
    const p = l.players[s.lot!.playerId]!;
    let pace = paces.get(teamId);
    if (!pace) paces.set(teamId, (pace = paceOf(r, l.teams[teamId]!.style, s.limits.maxSquad - squad0.length, `${s.seed}|${teamId}`)));
    const progress = progressOf(s, teamId);
    const held = clamp((pace.to - progress) / (pace.to - pace.from), 0, 1); // 1 early, falling to 0 late
    // Stop reserving for future sets once the useful supply dries up.
    const runway = r.ipl ? Math.min(held,1-progress) : held;
    const holdSpots = Math.max(0, Math.min(Math.ceil(pace.spots * runway), v.places));
    const budget = r.ipl ? v.purse : l.teams[teamId]!.purse;
    const holdPurse = Math.round(budget * pace.purse * runway);

    // Shortlist: the best fits still to come, with room for a few misses. Places held back do not earn names.
    const ranked = left.map((q) => ({ q, f: fit(teamId, q, v.squad, v.osLeft) })).filter((x) => x.f > 0)
      .sort((a, b) => b.f - a.f || (a.q.id < b.q.id ? -1 : 1));
    // It widens as the auction goes on and there is less left to wait for.
    const size = Math.ceil(Math.max(1, v.places - holdSpots * 0.5) * pace.reach * (1 + r.pacing.widenLate * progress));
    // Overseas places and role gaps are rationed too, so nobody lists eight overseas bowlers for one opening.
    const wide = size / Math.max(1, v.places);
    let overseas = Math.ceil(v.osLeft * Math.max(1, wide));
    const perRole = Object.fromEntries(ROLES.map((role) => {
      const have = v.squad.filter((q) => q.role === role).length;
      return [role, Math.ceil(Math.max(1, IDEAL[role] - have) * Math.max(1.5, wide * 1.3))];
    })) as Record<Role, number>;
    const shortlist: string[] = [];
    for (const { q } of ranked) {
      if (shortlist.length >= size) break;
      if (perRole[q.role] <= 0 || (q.overseas && overseas <= 0)) continue;
      perRole[q.role]--; if (q.overseas) overseas--;
      shortlist.push(q.id);
    }
    const rank = ranked.findIndex((x) => x.q === p) + 1; // 0 means not useful at all
    // Last option: this role is below strength and nobody usable is left in it after him.
    const count = v.squad.filter((q) => q.role === p.role).length;
    const lastOption = count < STARTERS[p.role] + 1 && rank > 0 && !ranked.some((x) => x.q !== p && x.q.role === p.role);
    // Best for a gap: a starting place in this role is empty and he is the pick of everyone left for it.
    const bestForGap = count < STARTERS[p.role] && rank > 0 && ranked.find((x) => x.q.role === p.role)!.q === p;
    const out = { progress, holdSpots, holdPurse, shortlist, rank, lastOption, bestForGap };
    plans.set(teamId, out);
    return out;
  }

  const read = (s: AuctionState, teamId: TeamId): Valuation => {
    if (!s.lot) return { limit: 0, why: [] };
    refresh(s);
    const hit = cache.get(teamId);
    if (hit) return hit;
    const player=l.players[s.lot.playerId]!;
    const rating=rated.get(player.id)!;
    // Leave an extra contender for a marquee import later in the order.
    // Marginal overseas lots can return in the accelerated round.
    if (r.ipl && player.overseas && s.lot.setId!==RECALL_SET && slots>0) {
      const better=overseasLeft.filter(id=>rated.get(id)!>rating).length;
      const marquee=overseasLeft.some(id=>rated.get(id)!>=Math.max(80,rating+2));
      if (better>=slots || (marquee && better===slots-1 && slots>1)) {
        const pass={limit:0,why:['saving an overseas spot for a stronger option']};
        cache.set(teamId,pass);
        return pass;
      }
    }
    let v = value(s, teamId);
    // With only ten recalls, classic owners cannot count on a second look at
    // domestic depth. Open at base for a useful fit if reserves are covered.
    if (!r.ipl && !v.limit && !player.overseas && s.lot.setId !== RECALL_SET &&
        rating >= r.pricing.recallBuyFrom && rating < priorityRating) {
      const room = views.get(teamId)!;
      if (room.places > plan(s,teamId).holdSpots && plan(s,teamId).rank && squadNeeds(room.squad,player) &&
          room.purse - Math.max(fillReserve(s,room),openReserve(room,player)) >= s.lot.basePrice) {
        v = {limit:s.lot.basePrice, why:['domestic depth at base price']};
      }
    }
    if (r.ipl && s.lot.setId!==RECALL_SET) {
      const discount = bargain(s,teamId);
      if (discount && discount.limit>v.limit) v=discount;
    }
    if (!v.limit && rated.get(s.lot.playerId)! >= priorityRating && !protectsPlace(views.get(teamId)!,l.players[s.lot.playerId]!)) v = support(s, teamId) ?? secondLook(s, teamId) ?? v;
    // Star-focused franchises protect the budget for their first choice until that lot closes.
    const primary = firstChoice.get(teamId);
    const target = primary && s.lot.index > primary.index && s.history[primary.index]?.teamId !== teamId ? backup.get(teamId) : primary;
    if (r.ipl && target && s.lot.index === target.index && v.limit) {
      const room = views.get(teamId)!;
      const ceiling = Math.max(v.limit, bidCeiling(rating,r));
      v = { limit: Math.floor(Math.min(ceiling,room.purse-fillReserve(s,room),v.limit * 1.08)), why: [primary === target ? 'primary target' : 'backup target',...v.why] };
    }
    if (target && s.lot.index < target.index) {
      const room = views.get(teamId)!;
      const reserve = Math.max(0, s.limits.minSquad - room.squad.length - 2) * r.squad.minFillCostLakh;
      const current = l.players[s.lot.playerId]!;
      const feasible = room.places>1 && (!target.player.overseas || room.osLeft>Number(current.overseas))
        && room.purse-reserve>=target.player.basePrice+s.lot.basePrice;
      // A missed first choice frees cash. Backup targets can still use up to
      // half of the current discretionary purse, provided both players fit.
      const saved = r.ipl ? Math.min(hold(target.player),(room.purse-reserve)*(primary===target ? .65 : .5)) : hold(target.player);
      const ceiling = Math.max(0, Math.floor(room.purse - reserve - saved));
      if ((!r.ipl || feasible) && v.limit > ceiling) v = { limit: ceiling, why: [`saving for ${target.player.name}`] };
    }
    // Owners near the soft cap differ on the last few increments. Keep
    // exceptional bidding wars separate from the ordinary budget curve.
    if (r.ipl && v.limit>r.pricing.softCapLakh && v.limit<=bidCeiling(rating,r)) {
      const restraint=roll(`${s.seed}|walk-away|${teamId}|${player.id}`);
      v={...v,limit:Math.floor(v.limit*(1-.12*restraint))};
    }
    const right = s.rights?.options[s.lot.playerId];
    if (right?.teamId === teamId && canMatch(s,s.lot.playerId) && right.limit >= v.limit) {
      // Open at base if needed, then let rivals discover the price.
      v = { limit: Math.min(v.limit, s.lot.basePrice), why: ['holding a Right to Match card'] };
    }
    cache.set(teamId, v);
    return v;
  };
  return Object.assign(read, { plan });

  // A discounted bid is worth making even when another club has opened.
  // Keep it below a normal offer and protect funds for the minimum squad.
  function bargain(s:AuctionState,teamId:TeamId):Valuation|null {
    const lot=s.lot!, p=l.players[lot.playerId]!, v=views.get(teamId)!;
    const ovr=rated.get(p.id)!;
    if (ovr<r.pricing.recallBuyFrom || !v.places || protectsPlace(v,p)) return null;
    if (p.overseas && (!v.osLeft || overseasLeft.indexOf(p.id)>=slots)) return null;
    const useful = squadNeeds(v.squad,p,q=>rated.get(q.id)!);
    if (ovr>=75) {
      const fit=strategies.get(teamId)!.fit(p);
      // Several owners may independently stretch for an XI player. The
      // actual price is still discovered by bids, with no forced runner-up.
      const specialist = useful && (fit>=1 || plan(s,teamId).shortlist.includes(p.id));
      const conviction = specialist ? .95 : useful ? .75 : .48;
      const premium = conviction * fit * (.9+.2*roll(`${s.seed}|pursuit|${teamId}|${p.id}`));
      const bid = marketPrice(ovr,mid!,r)*premium*(p.availableAfter ? .78 : 1);
      const budget = v.purse*Math.min(1,Math.max(.4+(ovr-75)*.06,1.6/v.places));
      const limit=Math.floor(Math.min(bid,budget,bidCeiling(ovr,r),v.purse-Math.max(fillReserve(s,v),openReserve(v,p))));
      if (limit>=lot.basePrice) return {limit,why:[specialist ? 'priority signing' : 'competition for proven quality']};
    }
    if (!useful) return null;
    const fraction=.45+.2*roll(`${s.seed}|value|${teamId}|${p.id}`);
    const offer=marketPrice(ovr,mid!,r)*fraction*(p.availableAfter ? .78 : 1);
    const limit=Math.floor(Math.min(offer,r.pricing.ceilingLakh,v.purse-Math.max(fillReserve(s,v),openReserve(v,p))));
    return limit>=lot.basePrice ? {limit,why:['value below the going rate']} : null;
  }

  /**
   * A good player nobody wants is a mistake, not a verdict. If no rival owner would open the bidding, the three he helps most
   * look again, ignoring timing and shortlists, and offer a bargain price. Rules and money still apply.
   */
  function secondLook(s: AuctionState, teamId: TeamId): Valuation | null {
    const lot = s.lot!, p = l.players[lot.playerId]!;
    const rivals = Object.keys(s.teams).filter((id) => !human(id) || id === teamId);
    if (rivals.some((id) => id !== teamId && !human(id) && value(s, id).limit > 0)) return null;
    const spare = (id: TeamId) => { const v = views.get(id)!; return p.overseas ? (v.osLeft > (waiting.get(id)?.length ?? 0) ? 1 : 0) : v.places > v.osLeft ? 1 : 0; };
    const able = rivals.filter((id) => {
      const v = views.get(id)!;
      return !protectsPlace(v,p) && v.places > 0 && !(p.overseas && v.osLeft <= 0) && v.purse - Math.max(fillReserve(s, v), openReserve(v, p)) >= lot.basePrice;
    }).map((id) => ({ id, f: fit(id, p, views.get(id)!.squad, views.get(id)!.osLeft) })).sort((a, b) => spare(b.id) - spare(a.id) || b.f - a.f || (a.id < b.id ? -1 : 1));
    if (!able.slice(0, 3).some((x) => x.id === teamId)) return null;
    const v = views.get(teamId)!;
    const offer = marketPrice(rated.get(p.id)!, mid!, r) * 0.5 * (0.8 + 0.4 * roll(`${s.seed}|${teamId}|${p.id}|again`));
    return { limit: Math.floor(Math.min(Math.max(lot.basePrice, offer), v.purse - Math.max(fillReserve(s, v), openReserve(v, p)))), why: ['too good to let go unsold'] };
  }
  /**
   * Reprice accelerated lots against remaining needs. Classic leagues
   * retain the original base-price uplift.
   */
  function recallOffer(s: AuctionState, teamId: TeamId, p: DPlayer, v: View): Valuation {
    const lot = s.lot!, g = r.pricing, ovr = rated.get(p.id)!;
    const needed=squadNeeds(v.squad,p,q=>rated.get(q.id)!);
    if (r.ipl && ovr>=g.recallBuyFrom && (needed || ovr>=75)) {
      const gap=v.squad.filter(q=>q.role===p.role).length<STARTERS[p.role];
      const urgency=gap ? 1.1 : needed ? .8 : .55;
      const estimate=marketPrice(ovr,mid!,r)*urgency*strategies.get(teamId)!.fit(p);
      const bid=estimate*(.85+.3*roll(`${s.seed}|recall|${teamId}|${p.id}`))*(p.availableAfter ? .78 : 1);
      const limit=Math.floor(Math.min(g.ceilingLakh,v.purse-fillReserve(s,v),Math.max(lot.basePrice,bid)));
      return limit>=lot.basePrice ? {limit,why:[gap ? 'last chance to fill a starting role' : 'accelerated round value']} : {limit:0,why:['not enough money left']};
    }
    if (ovr < g.recallBuyFrom || !needed) return { limit: 0, why: ['no need for him'] };
    const room = v.purse - fillReserve(s, v);
    if (room < lot.basePrice) return { limit: 0, why: ['not enough money left'] };
    const lift = g.recallLift * clamp((ovr - g.recallBuyFrom + 1) / 6, 0.3, 1) * (0.6 + 0.4 * roll(`${s.seed}|${teamId}|${p.id}|again`));
    return { limit: Math.floor(Math.min(room, lot.basePrice * (1 + lift))), why: ['a bargain in the accelerated round'] };
  }
  /**
   * A star is never a giveaway. Any owner with a place, the money and a use for him bids up to part of his going rate,
   * even if he was not its first choice, so the last star of an auction is not sold for base price to a lone bidder.
   */
  function support(s: AuctionState, teamId: TeamId): Valuation | null {
    const lot = s.lot!, p = l.players[lot.playerId]!, v = views.get(teamId)!, g = r.pricing;
    if (shineOf(p) < 0.5 || human(teamId) || v.places <= 0 || (p.overseas && v.osLeft <= 0)) return null;
    if (!squadNeeds(v.squad, p, (q) => rated.get(q.id)!)) return null;
    const offer = (marketPrice(rated.get(p.id)!, mid!, r) - 30) * g.supportShare * heat * (0.85 + 0.3 * roll(`${s.seed}|${teamId}|${p.id}|support`));
    const limit = Math.floor(Math.min(offer, v.purse - Math.max(fillReserve(s, v), openReserve(v, p))));
    return limit >= lot.basePrice ? { limit, why: ['would not let a star go cheap'] } : null;
  }
  /** Money that must stay back to reach a legal squad after this buy. */
  function fillReserve(s: AuctionState, v: View): number {
    return Math.max(0, s.limits.minSquad - v.squad.length - 1) * r.squad.minFillCostLakh;
  }

  /** While overseas places are scarce, each one a team still holds needs enough money behind it to open the bidding. */
  function openReserve(v: View, p: DPlayer): number {
    if (tight < 1) return 0;
    const dearest = overseasLeft.reduce((n, id) => (id !== p.id && rated.get(id)! >= priorityRating ? Math.max(n, l.players[id]!.basePrice) : n), 0);
    return Math.max(0, Math.min(v.osLeft, v.places) - (p.overseas ? 1 : 0)) * dearest;
  }

  function value(s: AuctionState, teamId: TeamId): Valuation {
    const lot = s.lot!, g = r.pricing;
    const p = l.players[lot.playerId]!;
    const style = r.styles[l.teams[teamId]!.style];
    const v = views.get(teamId)!;
    if (v.places <= 0 || (p.overseas && v.osLeft <= 0)) return { limit: 0, why: [] };
    const why:string[] = r.ipl ? [] : taste(p, style, r).why;
    const ovr = rated.get(p.id)!, back = lot.setId === RECALL_SET;
    if (back) return recallOffer(s, teamId, p, v);
    const same = v.squad.filter((q) => q.role === p.role).map((q) => rated.get(q.id)!).sort((a, b) => b - a);
    const gap = IDEAL[p.role] - same.length;
    const bar = same[STARTERS[p.role] - 1] ?? 0; // the weakest current starter in this role
    /** 0 for a squad player, 1 for the very best this room has seen. Half or more is a star. */
    const shine = shineOf(p);
    const star = shine >= 0.5 && ovr >= g.qualityRating && ovr > bar - 3 && gap >= -1;

    // Is he worth a place now, or is it better to wait?
    const pl = plan(s, teamId);
    const need = Math.max(0, s.limits.minSquad - v.squad.length);
    const usable = left.length / Math.max(1, Object.keys(s.teams).length * 3);
    const must = need > 0 && need >= usable; // running out of lots to reach a legal squad
    const improvement = r.ipl && ovr>=g.recallBuyFrom ? upgrade(ovr,same,STARTERS[p.role],g.depthUpgrade) : null;
    const listed = pl.shortlist.includes(p.id) || !!improvement;
    if (improvement==='depth') why.push('upgrades the bench');
    if (improvement==='starter' && bar) why.push('upgrades the XI');
    const rare = star || (listed && ovr >= bar + 3 && (pl.bestForGap || pl.rank <= Math.max(1, Math.round(v.places * 0.35))));
    // Places for good overseas players still to come are spoken for while there are barely enough to go round.
    const osHeld = p.overseas ? 0 : Math.min(v.osLeft, Math.round(v.osLeft * tight));
    const free = v.places - Math.max(ovr >= g.qualityRating ? 0 : osHeld, pl.holdSpots);
    const priorityImport = r.ipl && p.overseas && ovr>=priorityRating && overseasLeft.indexOf(p.id)<slots;
    if (!must && !priorityImport) {
      if (p.overseas && overseasLeft.indexOf(p.id) >= slots) return { limit: 0, why: ['overseas places are for better players still to come'] };
      if (p.overseas && !star && !pl.lastOption && v.osLeft <= (waiting.get(teamId)?.length ?? 0)) return { limit: 0, why: [`keeping an overseas place for ${waiting.get(teamId)![0]!.name}`] };
      if (r.ipl ? protectsPlace(v,p) : !p.overseas && !pl.lastOption && tight === 1 && v.osLeft > 0 && v.places <= v.osLeft) return { limit: 0, why: ['last places are for overseas players still to come'] };
      if (back ? !pl.rank : !listed && !star && !pl.lastOption) return { limit: 0, why: [pl.rank ? 'better fits still to come' : 'already covered'] };
      // Places are only worth saving for better fits still to come: one of the best fits left for the places it has is bought now.
      if (free <= 0 && !rare && improvement!=='starter' && !pl.lastOption && pl.rank > v.places) return { limit: 0, why: ['saving places for later sets'] };
    }

    if (priorityImport) why.push('one of the best overseas options left');
    // Start from the room's price for his rating. An owner's own eye can move that rating a little, never a lot.
    const eyes = ovr + clamp(seen(teamId, p) - ovr, -1.5, 1.5);
    let k = heat * style.spend / Math.sqrt(style.thrift);
    if (r.ipl) {
      const {form,upside} = report(p);
      if (form>.6) why.push('strong last season');
      if (upside>.75) why.push('projected growth');
      const policy = strategies.get(teamId)!;
      const fit = policy.fit(p);
      k *= fit * (p.availableAfter ? .78 : 1);
      if (fit >= 1.1) why.unshift(policy.label);
      const rivals = [...views.values()].filter(x => x.places && x.squad.filter(q => q.role === p.role).length < STARTERS[p.role]).length;
      if (gap > 0 && rivals >= 3 && (pl.lastOption || must)) { k *= 1.14; why.unshift('rivals chasing the same shortage'); }
      if (l.auction?.kind === 'mini' && gap > 0 && star) k *= 1.1;
    }
    if (gap >= 2) { k *= gap >= 3 ? 1.2 : 1.12; why.unshift(`short of ${ROLE_PLURAL[p.role].toLowerCase()}`); }
    else if (gap === 1) k *= 1.05;
    else if (gap === 0) k *= 0.94;
    else k *= 0.8;
    if (improvement==='depth') k *= .84;
    if (ovr > bar + 2) { k *= 1.1; why.push(bar ? `better than a current starter (${bar})` : 'would start'); } else if (ovr < bar - 1) k *= 0.85;

    // Scarcity: how many as good as him, in his role, could this team still get?
    const rivals = left.filter((q) => q !== p && q.role === p.role && rated.get(q.id)! >= ovr - 1 && (!q.overseas || v.osLeft > 0)).length;
    if (r.ipl && gap>0) {
      const demand = [...views.values()].filter(w => w.places && (!p.overseas || w.osLeft>0)
        && w.purse>=lot.basePrice && w.squad.filter(q=>q.role===p.role).length<IDEAL[p.role]).length;
      k *= scarcityPremium(demand,rivals);
    }
    if (rivals === 0) { k *= g.lastOfKind; why.unshift(`last good ${ROLE_LABEL[p.role].toLowerCase()} left`); }
    else if (rivals <= 2) { k *= 1 + (g.lastOfKind - 1) * (rivals === 1 ? 0.6 : 0.3); why.push(`few similar ${ROLE_PLURAL[p.role].toLowerCase()} left`); }
    else if (rivals > 6) k *= 0.92;
    // With one overseas place left, wait for the best of them, and pay up when he comes.
    if (p.overseas && v.osLeft === 1) {
      const better = left.filter((q) => q !== p && q.overseas && rated.get(q.id)! > ovr + 1).length;
      k *= better >= 3 ? 0.88 : better === 0 ? 1.08 : 1;
    }
    if (free <= 0 && rare) why.unshift('too good a fit to wait');

    // Owners with more to spend per open place than the room will stretch; tight ones hold back.
    const rich = richAtOpen.get(teamId) ?? 1;
    k *= rich;
    if (r.ipl && l.season > 2027) {
      // A club that missed its targets has more to spend per remaining spot.
      // Compare cash left with the share of useful talent and places left.
      const opening = l.teams[teamId]!.purse;
      const initialPlaces = s.limits.maxSquad - base.get(teamId)!.length;
      const remaining = Math.min(1 - pl.progress, v.places / Math.max(1,initialPlaces));
      const surplus = v.purse - Math.max(fillReserve(s,v), opening * remaining);
      const stretch = clamp(surplus / Math.max(1, opening), 0, .6);
      if (stretch > 0 && (gap > 0 || improvement || listed)) {
        k *= 1 + stretch;
        if (stretch > .15) why.push('spare budget for a remaining target');
      }
    }
    if (rich >= 1.2) why.push('more to spend than most rivals');

    // Seeded temperament: how bold this team is today, how it sees this player, and now and then a star everyone must have.
    k *= 1 + g.teamSwing * (2 * roll(`${s.seed}|${teamId}|bold`) - 1);
    k *= 1 + g.playerSwing * (2 * roll(`${s.seed}|${teamId}|${p.id}`) - 1);

    const toFill = Math.max(0, v.wants - 1) * r.squad.minFillCostLakh * 1.5;
    // The purse held for later sets is soft: stars, rare fits and last options may use some of it.
    const later = pl.holdPurse * (star ? 0.8 : rare || pl.lastOption ? 0.5 : 1);
    // One star still to come is worth saving for: most of his price stays back, less of it when this one is a star too.
    // Every star still to come that this owner is saving for: what it keeps back for them, less when this one is a star too.
    // Only stars it could still fit after buying this one count: with one place left, it is him or them.
    let placesAfter = v.places - 1, osAfter = v.osLeft - (p.overseas ? 1 : 0), next = 0;
    for (const q of [...(waiting.get(teamId) ?? [])].sort((a, b) => hold(b) - hold(a))) {
      if (placesAfter <= 0) break;
      if (q.overseas && osAfter <= 0) continue;
      next += hold(q); placesAfter--; if (q.overseas) osAfter--;
    }
    next *= star ? g.starOnStar : 1;
    if (r.ipl) next = Math.min(next,v.purse*.65*(1-pl.progress));
    // A star it has been saving for may take most of the purse; otherwise one player takes at most a share of it.
    const saved = planned.get(p.id)?.has(teamId) ?? false;
    const share = Math.max(style.maxShare + g.starShare * shine, 1.4 / Math.max(1, v.places), saved ? g.savedShare : 0);
    const cap = Math.min(v.purse * Math.min(1, share), v.purse - Math.max(fillReserve(s, v), toFill, later, Math.min(next, v.purse * 0.85), openReserve(v, p)));
    // In this auction's bidding war, the two owners in it go to their war price, past the usual ceiling, as far as money allows.
    const fight = war?.playerId === p.id ? war.limits.get(teamId) : undefined;
    if (fight) return { limit: Math.floor(Math.min(fight, v.purse - Math.max(fillReserve(s, v), toFill, openReserve(v, p)))), why: ['caught up in a bidding war', ...why] };
    const full = 30 + (marketPrice(eyes, mid!, r) - 30) * k;
    const ceiling = bidCeiling(ovr,r);
    const slope = ceiling > g.ceilingLakh ? Math.min(1,g.softCapSlope + .16) : g.softCapSlope;
    const offer = full > g.softCapLakh ? g.softCapLakh + (full - g.softCapLakh) * slope : full;
    let limit = Math.floor(Math.min(offer, ceiling, cap));
    // Owners still open the bidding for a useful player whose base price is a shade high, and take bargains in the accelerated round.
    const useful = must || pl.lastOption || (listed && limit >= lot.basePrice * 0.6);
    if (useful && limit < lot.basePrice && lot.basePrice <= v.purse - Math.max(fillReserve(s, v), toFill, openReserve(v, p))) { limit = lot.basePrice; if (must) why.push('needed for a legal squad'); }
    if (limit < lot.basePrice) return { limit: 0, why: ['costs more than he is worth here'] };
    if (!why.length && pl.progress > 0.6) why.push('held money back for the later sets');
    return { limit, why };
  }
}

/** Explains any earlier sale by putting the room back to how it stood when that player came up. */
export function explainSale(l: League, s: AuctionState, h: LotResult): string | null {
  if (!h.teamId) return null;
  const bids = [{ teamId: h.teamId, amount: h.price!, at: 0 }];
  return explainWin(l, { ...s, lot: { ...s.order[h.lotIndex]!, id: `L${h.lotIndex + 1}`, index: h.lotIndex, status: 'sold', openedAt: 0, deadline: 0, bids, passes: [], extensions: 0, fast: false } });
}

/** One sentence on why a rival won the lot just settled. */
export function explainWin(l: League, s: AuctionState): string | null {
  const lot = s.lot, win = lot && leadingBid(lot);
  if (!lot || !win) return null;
  const style = l.rules.styles[l.teams[win.teamId]!.style];
  if (s.history[lot.index]?.matched) return `${win.teamId} (${style.label.toLowerCase()}): used a Right to Match card.`;
  const v = ownerValuation(l)({ ...s }, win.teamId);
  const why = v.why.slice(0, 2).join(', ') || (win.amount < v.limit * 0.75 ? 'went for less than its estimate' : 'fits the plan');
  return `${win.teamId} (${style.label.toLowerCase()}): ${why}.`;
}

/** Auction prices run at about twice plain rating value, so keeping someone is judged against that. */
const KEEP_MARKET = 2.1;

/** Ranks an owner's squad by how much they would want to keep each player. */
export function keepScore(p: DPlayer, cost: number, l: League, teamId: TeamId, depth: number): { score: number; why: string } {
  const style = l.rules.styles[l.teams[teamId]!.style];
  const { worth, why } = taste(p, style, l.rules);
  const last = p.seasons.find((x) => x.season === l.season - 1);
  const used = last ? Math.min(1, last.m / 10) : 0;
  const scarce = depth <= STARTERS[p.role] ? 1.12 : depth > IDEAL[p.role] ? 0.8 : 1;
  const mode=direction(l,teamId).mode;
  const score = timelineFit(mode,p,l.season) * worth * KEEP_MARKET * scarce * (0.88 + 0.18 * used) - cost * style.thrift;
  const bits = [mode, `rated ${overall(p)}`, `age ${p.age}`, ...why];
  if (used >= 0.8) bits.push('played nearly every match');
  return { score, why: bits.slice(0, 3).join(', ') };
}

export const roleDepth = (p: DPlayer, squad: readonly DPlayer[]) =>
  squad.filter((q) => q.role === p.role && (overall(q) > overall(p) || (overall(q) === overall(p) && q.id <= p.id))).length;

export function needsSummary(squad: readonly DPlayer[]): string {
  const short = ROLES.map((role) => [role, IDEAL[role] - squad.filter((p) => p.role === role).length] as const).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  return short.length ? `Needs ${short.slice(0, 3).map(([role, n]) => `${n} ${(n === 1 ? ROLE_LABEL[role] : ROLE_PLURAL[role]).toLowerCase()}`).join(', ')}` : 'No role gaps';
}
export const bowlingOptions = (squad: readonly DPlayer[]) => squad.filter((p) => isBowler(p.role)).length;
