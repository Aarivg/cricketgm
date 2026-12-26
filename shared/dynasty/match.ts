import { ground, surface } from './grounds.ts';
/**
 * T20 match model. Each innings runs through powerplay, middle and death phases. Within a phase every delivery is one
 * seeded draw from outcome odds set by: batter skill, bowler skill, pitch and home edge, wickets in hand, and the chase.
 * Both sides always play under the same odds. Nothing looks at who the user is, the table, or past results.
 */
import { attributes } from './development.ts';
import { delivery } from './splits.ts';
import { emptyPractice } from './profile.ts';
import { hash, mulberry32 } from '../rng.ts';
import type { TeamId } from '../types.ts';
import type { DynastyRules } from './rules.ts';
import { isBowler } from './rules.ts';
import type { BatLine, BowlLine, DPlayer, ImpactSwap, Innings, MatchResult, Career, Skills, Splits, Stand } from './types.ts';

/** A side: the eleven in batting order, and up to five Impact Player substitutes. */
export interface Side {
  pair?: Record<string, number>;
  skipper?: { id: string; style: string };
  overs?: Record<string, [string, string]>;
  teamId: TeamId;
  xi: DPlayer[];
  toss?: Career['toss'];
  fixedOrder?: boolean;
  subs?: DPlayer[];
}
/** An optional feed for the live viewer. All numbers describe the score just after the ball. */
export interface LiveBall {
  allocation?:number;
  teamId: TeamId;
  innings: number; // 1 and 2, then successive pairs of Super Over innings
  balls: number; runs: number; wkts: number;
  scored: number; wide: boolean; wicket: boolean;
  target: number | null;
  batter?: BatLine; partner?: BatLine; bowler?: BowlLine; caughtBy?: string;
}
export interface MatchInput {
  knockout?:boolean;
 wear?:number;
  feed?: LiveBall[];
  seed: string; home: Side; away: Side; venue: TeamId; neutral: boolean; rules: DynastyRules;
  /** Extra skill per player id for this match, such as a season-long lift. */
  boost?: Record<string, number>;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Overs per bowler, in order, obeying the per-bowler cap and no back-to-back overs. */
export function bowlingPlan(xi: DPlayer[], r: DynastyRules, spinEdge: number): DPlayer[] {
  return [...oversFor(xi, r, spinEdge)];
}

function* oversFor(xi: DPlayer[], r: DynastyRules, spinEdge: number, situation?: () => { batter: DPlayer; urgent: boolean },schedule?:Side["overs"]) {
  const { maxOvers, maxOversPerBowler: cap } = r.season;
  const leadership=Math.max(...xi.map(p=>attributes(p).leadership));
  const rate = (p: DPlayer) => p.bowl + p.form * r.match.formWeight + (p.bowlStyle === 'spin' ? spinEdge : 0);
  const options = xi.filter((p) => isBowler(p.role)).sort((a, b) => rate(b) - rate(a) || (a.id < b.id ? -1 : 1));
  const left = new Map<string, number>();
  // Best bowlers get full quotas; the last places share what remains.
  let todo = maxOvers;
  options.forEach((p, i) => {
    const behind = options.length - i - 1;
    const weak = i >= 4 && behind > 0 ? Math.ceil(todo / (behind + 1)) : cap;
    const n = Math.min(cap, todo, weak);
    left.set(p.id, n);
    todo -= n;
  });
  let last: string | undefined;
  for (let over = 1; over <= maxOvers; over++) {
    const live = situation?.();
    const remaining = maxOvers - over + 1;
    const fits = (p: DPlayer) => {
      // After this over, every bowler's remaining overs must still fit without bowling twice in a row.
      const after = remaining - 1;
      return options.every((q) => {
        const n = left.get(q.id)! - (q === p ? 1 : 0);
        return n <= (q === p ? Math.floor(after / 2) : Math.ceil(after / 2));
      });
    };
    const want = (p: DPlayer) => {
      const n = left.get(p.id)!;
      const death = over > maxOvers*.75, power = over <= r.match.phases[0]!.toOver;
      const deathEdge = p.profile.skills.death - p.bowl;
      const matchup = p.bowlStyle === 'spin' ? 'spin' : 'pace';
      const weakness = live ? live.batter.bat - live.batter.profile.skills[matchup] : 0;
      const urgency = live?.urgent ? 0.9 : 0.35;
      const assigned = p.spell === (death ? 'Death' : power ? 'Powerplay' : 'Middle');
      return (
        overPreference(schedule,over,p.id)+(assigned ? 16 : p.spell === 'Death' && !live?.urgent ? -7 : 0) +
        weakness * (leadership / 110) +
        deathEdge * (death ? 1 : -0.35) +
        rate(p) * (death ? 1 : urgency) +
        (p.bowlStyle === 'pace' ? (death ? 9 : power ? 12 : -8) : power ? -10 : death ? -12 : 10) +
        n * 4 -
        (power && n <= 2 ? 10 : 0)
      );
    };
    const can = options.filter((p) => left.get(p.id)! > 0 && p.id !== last);
    const pickFrom = can.filter(fits);
    const next = (pickFrom.length ? pickFrom : can).sort((a, b) => want(b) - want(a) || (a.id < b.id ? -1 : 1))[0]!;
    left.set(next.id, left.get(next.id)! - 1);
    last = next.id;
    yield next;
  }
}

interface Conditions { runs: number; spin: number; pace: number }

const overseasIn = (xi: readonly DPlayer[]) => xi.filter((p) => p.overseas).length;
const byId = (a: DPlayer, b: DPlayer) => (a.id < b.id ? -1 : 1);

/**
 * The Impact Player rule, at the innings break. The side that batted first brings on its best bench bowler for its weakest
 * specialist batter. The side about to chase brings on its best bench batter for the bowler who bats worst. A swap is made
 * only if it helps, and never leaves more than the overseas limit on the field.
 */
export function impactSwap(side: Side, need: 'bowler' | 'batter', r: DynastyRules,spin=0,required=0): { side: Side; swap: ImpactSwap } | null {
  const attackFit=(p:DPlayer)=>p.bowl+(p.bowlStyle==='spin'?spin:0);
  const chaseFit=(p:DPlayer)=>p.bat+(required>=9?(attributes(p).finishing-p.bat)*.4:0);
  const subs = side.subs ?? [];
  if (!subs.length) return null;
  const xi = side.xi, keepers = xi.filter((p) => p.role === 'WK').length;
  const fitsOverseas = (out: DPlayer, inn: DPlayer) => overseasIn(xi) - (out.overseas ? 1 : 0) + (inn.overseas ? 1 : 0) <= r.lineup.maxOverseas;
  let out: DPlayer | undefined, inn: DPlayer | undefined;
  if (need === 'bowler') {
    out = xi.filter((p) => p.role === 'BAT' || (p.role === 'WK' && keepers > 1)).sort((a, b) => a.bat - b.bat || byId(a, b))[0];
    const attack = xi.filter((p) => isBowler(p.role)).map((p) => p.bowl).sort((a, b) => b - a);
    const fifth = attack[Math.min(4, attack.length - 1)] ?? 0;
    inn =
      out &&
      subs
        .filter((p) => isBowler(p.role) && fitsOverseas(out!, p) && p.bowl >= fifth - 4)
        .sort((a, b) => attackFit(b) - attackFit(a) || byId(a, b))[0];
  } else {
    out = xi.filter((p) => p.role === 'PACE' || p.role === 'SPIN').sort((a, b) => a.bat - b.bat || byId(a, b))[0];
    inn =
      out &&
      subs
        .filter(
          (p) =>
            (p.role === 'BAT' || p.role === 'WK' || p.role === 'AR') &&
            fitsOverseas(out!, p) &&
            p.bat >= out!.bat + 8,
        )
        .sort((a, b) => chaseFit(b) - chaseFit(a) || byId(a, b))[0];
  }
  if (!out || !inn) return null;
  const rest = xi.filter((p) => p !== out);
  // A batter coming in goes into the order ahead of the first player below him, never above the top three.
  const at = need === 'batter' ? Math.max(3, rest.findIndex((p, i) => i >= 3 && p.bat < inn!.bat)) : rest.length;
  const order = [...rest.slice(0, at < 0 ? rest.length : at), inn, ...rest.slice(at < 0 ? rest.length : at)];
  return { side: { ...side, xi: order, subs: subs.filter((p) => p !== inn) }, swap: { teamId: side.teamId, in: inn.id, out: out.id, innings: 2 } };
}

function playInnings(o: {
  stopAt?:number;
  feed?: LiveBall[];
  rnd: () => number; bat: Side; bowl: Side; batEdge: number; bowlEdge: number; cond: Conditions; target: number | null; r: DynastyRules;
  boost: Record<string, number>;
}): Innings {
  const { rnd, r, cond, target, boost } = o;
  const overs = r.season.maxOvers;
  const order = [...o.bat.xi];
  const analysis: Record<string,Splits> = {}, catches: Record<string,number> = {};
  let stand: Stand | undefined, start = 0;
  function partnership() {
    if (runs - start > (stand?.runs ?? 0)) stand = { teamId: o.bat.teamId, runs: runs - start, pair: [order[striker]!.id, order[other]!.id] };
  }
  const practice: Record<string, Skills> = {};
  const usage = (id: string) => practice[id] ??= emptyPractice();
  const bat: BatLine[] = o.bat.xi.map((p) => ({ id: p.id, r: 0, b: 0, f: 0, s: 0, how: null, by: null }));
  const bowl = new Map<string, BowlLine>();
  const phases = r.match.phases.map(() => ({ runs: 0, wkts: 0, balls: 0 }));
  let runs = 0, wkts = 0, balls = 0, extras = 0, striker = 0, other = 1, nextIn = 2;

  const plan = oversFor(o.bowl.xi, r, cond.spin - cond.pace, () => ({
    batter: order[striker]!,
    urgent: balls > 0 && (target ? target - runs <= (overs * 6 - balls) * 1.35 : runs > 1.55 * balls),
  }),o.bowl.overs);
  const done = () => wkts >= 10 || (target !== null && runs >= target);
  for (let over = 1; over <= (o.stopAt??overs) && !done(); over++) {
    const b: DPlayer = plan.next().value!;
    const line = bowl.get(b.id) ?? { id: b.id, b: 0, r: 0, w: 0 };
    bowl.set(b.id, line);
    const pi = r.match.phases.findIndex((x) => over >= x.fromOver && over <= x.toOver);
    const odds = r.match.phases[pi]!, ph = phases[pi]!;
    const death = over > overs*.75 ? (b.profile.skills.death - b.bowl) * 0.65 : 0;
    const style = b.bowlStyle === 'spin' ? 'spin' : 'pace';
    const a = attributes(b);
    const phase = ['Powerplay','Middle','Death'][pi]!;
    const bowlKeys = ['Bowl · Total', 'Bowl · ' + phase, target ? 'Bowl · Defending' : 'Bowl · First'];
    const figures = analysis[b.id] ??= {};
    const craft = pi === 2 ? a.yorkers : pi === 0 && style === 'pace' ? a.swing : a.variations;
    const bowlSkill = b.profile.talent.bowl + (craft + a.movement - 2*b.bowl) * .17 + death + (boost[b.id] ?? 0) + b.form * r.match.formWeight + o.bowlEdge + (b.bowlStyle === 'spin' ? cond.spin : cond.pace);

    const emit = (scored: number, wide = false, caughtBy?: string) => {
      o.feed?.push({ ...(overs<20?{allocation:overs*6}:{}), teamId: o.bat.teamId, innings: target === null ? 1 : 2, target, balls, runs, wkts,
        scored, wide, wicket: !!bat[striker]!.how, batter: { ...bat[striker]! }, partner: { ...bat[other]! },
        bowler: { ...line }, caughtBy });
    };
    for (let legal = 0; legal < 6 && !done();) {
      if (rnd() < odds.wide * (1 + (b.bowl - a.accuracy) / 50)) {
        delivery(figures,bowlKeys,1,false,true);
        runs++; extras++; line.r++; ph.runs++;
        if (o.feed) emit(1,true);
        continue;
      }
      const me = bat[striker]!, p = order[striker]!;
      usage(p.id)[style]++;
      if (pi === 0) usage(p.id).powerplay++;
      if (over > overs*.75) usage(b.id).death++;
      // Batters take a few balls to settle, and tailenders' raw skill shows.
      const settle = Math.min(4, me.b * 0.22) - 2;
      const skills = p.profile.skills;
      const matchup =
        (skills[style] - p.bat) * 0.5 + (pi === 0 ? (skills.powerplay - p.bat) * 0.45 : 0);
      const t = attributes(p);
      const batKeys = ['Bat · Total', 'Bat · ' + phase, 'Bat · vs ' + style, 'Bat · No. ' + (striker+1), target ? 'Bat · Chasing' : 'Bat · First'];
      const batting = analysis[p.id] ??= {};
      const exp = p.positions ?? [0, 0, 0],
        fit = exp[striker < 3 ? 0 : striker < 5 ? 1 : 2]!;
      const skill =
        p.profile.talent.bat + (o.bat.pair?.[[p.id,order[other]!.id].sort().join('|')]??0) -
        Math.min(2, Math.max(0, (Math.max(...exp) - 5) / 5)) * Math.max(0, 1 - fit / 6) +
        (t.timing - p.bat) * 0.14 +
        (t.technique - p.bat) * 0.06 +
        (target ? (t.temperament - 70) * 0.025 : 0) -
        (a.pace ? (a.pace - b.bowl) * 0.03 : 0) +
        (target ? (t.chasing - p.bat) * 0.2 : 0) +
        (pi === 2 ? (t.finishing - p.bat) * 0.27 : 0) +
        matchup +
        (boost[p.id] ?? 0) +
        p.form * r.match.formWeight +
        o.batEdge +
        settle;
      const edge = clamp((skill - bowlSkill) / 10, -4.5, 3);

      const left = overs * 6 - balls, inHand = 10 - wkts;
      // How hard to swing: wickets in hand early, the required rate when chasing.
      const resources = inHand - 1.5 - (left / (overs * 6)) * 6.5;
      let push = clamp(resources * 0.05, -0.22, 0.2);
      if (target !== null) {
        const need = ((target - runs) / left) * 6;
        const par = 8.4 + (over > 15 ? 1.4 : over > 6 ? 0 : 0.2);
        push = clamp(push * 0.6 + (need - par) * 0.055, -0.3, 0.55);
      }
      const tactics=fieldPlan(o.bowl,over/overs,!!target&&target-runs>(overs*6-balls)*1.5,r.match.phases[0]!.toOver/overs);
const deep=tactics<0;
      const fielders = deep
        ? [...o.bowl.xi].sort((x, y) => attributes(y).fielding - attributes(x).fielding).slice(0, 5)
        : o.bowl.xi;
      const fielder = fielders[(balls * 7 + wkts) % fielders.length]!;
      const field = attributes(fielder);
      const boundary = Math.exp(
        tactics * 0.06 +
          (t.power - p.bat + b.bowl - a.economy) * 0.006 +
          (70 - field.fielding) * 0.002 +
          0.125 * edge +
          push * 1.15 +
          cond.runs,
      );
      const single = Math.exp((t.rotation-p.bat)*.007 + 0.035 * edge + push * 0.1 + cond.runs * 0.4);
      const out = Math.exp(
        tactics * 0.05 +
          (a.strike - b.bowl + p.bat - t.defence) * 0.007 +
          (field.catching - 70) * 0.003 +
          -0.17 * edge +
          push * 0.95 -
          cond.runs * 0.3,
      );
      const w = [
        odds.wicket * out, odds.one * single, odds.two * single, odds.three, odds.four * boundary, odds.six * boundary * Math.exp(0.05 * edge), odds.dot,
      ];
      let x = rnd() * w.reduce((a, c) => a + c, 0), k = 0;
      while (k < w.length - 1 && x >= w[k]!) { x -= w[k]!; k++; }

      legal++; balls++; me.b++; line.b++; ph.balls++;
      if (k === 0) {
        wkts++; ph.wkts++;
        const d = rnd();
        me.how = d < 0.06 ? 'run out' : d < 0.24 ? 'bowled' : d < 0.34 ? 'lbw' : 'caught';
        if (me.how === 'caught') catches[fielder.id] = (catches[fielder.id] ?? 0) + 1;
        delivery(batting,batKeys,0,true);
        delivery(figures,bowlKeys,0,me.how !== 'run out');
        partnership(); start = runs;
        if (me.how !== 'run out') { me.by = b.id; line.w++; }
        if (o.feed) emit(0,false,me.how === 'caught' ? fielder.id : undefined);
        if (nextIn < 11) {
          // Promote a better matchup when rebuilding or when the required rate climbs.
          if (!o.bat.fixedOrder && nextIn < 8) {
            const attack = target ? (target - runs) * 6 > 10 * (left - 1) : over >= 16;
            const fit = (q: DPlayer) => {
              const skills = q.profile.skills;
              const hitting = attack || pi === 0 ? skills.powerplay : q.bat;
              return skills[style] + hitting + q.form;
            };
            let best = nextIn;
            for (let i = nextIn + 1; i < Math.min(nextIn + 3, 11); i++) {
              if (fit(order[i]!) > fit(order[best]!) + 2) best = i;
            }
            [order[nextIn], order[best]] = [order[best]!, order[nextIn]!];
            [bat[nextIn], bat[best]] = [bat[best]!, bat[nextIn]!];
          }
          striker = nextIn++;
        }
        continue;
      }
      const scored = k === 6 ? 0 : [0, 1, 2, 3, 4, 6][k]!;
      delivery(batting,batKeys,scored,false);
      delivery(figures,bowlKeys,scored,false);
      runs += scored; me.r += scored; line.r += scored; ph.runs += scored;
      if (scored === 4) me.f++;
      if (scored === 6) me.s++;
      if (o.feed) emit(scored);
      if (scored % 2) [striker, other] = [other, striker];
    }
    [striker, other] = [other, striker];
  }
  if (wkts < 10) partnership();
  return { teamId: o.bat.teamId, analysis, catches, stand, runs, wkts, balls, extras, phases, practice, bat: bat.filter((_, i) => i < Math.max(2, nextIn)), bowl: [...bowl.values()] };
}

/** One over a side, two wickets, best hitters against the best bowler. Repeats if level, then a seeded draw decides. */
function superOver(rnd: () => number, sides: [Side, Side], r: DynastyRules, feed?: LiveBall[]): { winner: 0 | 1; runs: [number, number]; note: string } {
  const bats = (s: Side) => [...s.xi].sort((a, b) => b.bat - a.bat || (a.id < b.id ? -1 : 1)).slice(0, 3).reduce((t, p) => t + p.profile.talent.bat, 0) / 3;
  const ball = (s: Side) => Math.max(...s.xi.filter((p) => isBowler(p.role)).map((p) => p.profile.talent.bowl + (p.profile.skills.death - p.bowl) * 0.65));
  const over = (bat: Side, bowl: Side, target: number | null, innings: number) => {
    const edge = clamp((bats(bat) - ball(bowl)) / 10, -3, 3);
    let runs = 0, out = 0;
    for (let i = 0; i < 6 && out < 2 && (target === null || runs < target); i++) {
      const x = rnd(), w = 0.1 * Math.exp(-0.17 * edge), hit = 0.36 * Math.exp(0.125 * edge);
      const before = runs;
      if (x < w) out++;
      else if (x < w + hit) runs += rnd() < 0.5 ? 4 : 6;
      else runs += rnd() < 0.62 ? 1 : rnd() < 0.4 ? 2 : 0;
      // This tiebreak uses aggregate team skills, so do not attribute balls to individuals.
      feed?.push({ teamId: bat.teamId, innings, target, balls: i+1, runs, wkts: out,
        scored: runs-before, wide: false, wicket: x < w });
    }
    return runs;
  };
  let runs: [number, number] = [0, 0];
  for (let n = 1; n <= r.match.superOverMaxRounds; n++) {
    // The side that batted second bats first in the super over.
    const b = over(sides[1], sides[0], null, n*2+1);
    const a = over(sides[0], sides[1], b + 1, n*2+2);
    runs = [a, b];
    if (a !== b) return { winner: a > b ? 0 : 1, runs, note: n > 1 ? `after ${n} super overs` : '' };
  }
  return { winner: rnd() < 0.5 ? 0 : 1, runs, note: 'level after every super over, decided by draw' };
}

export function forecast(seed: string, venue: TeamId, r: DynastyRules) {
  const rnd = mulberry32(hash(seed + '|weather'));
  const v = r.venues[venue] ?? { name: venue, runs: 0, spin: 0, pace: 0 };
  const strip = surface(seed, venue);
  const swing = strip.runs + (rnd() + rnd() - 1) * 2 * r.match.pitchSwing;
  const turn = strip.turn + Math.round((rnd() - 0.5) * 3);
  const cond: Conditions = { runs: v.runs + swing, spin: v.spin + turn, pace: v.pace - turn };
  const dew = rnd() < strip.dew;
  const pitch = cond.runs > 0.06 ? 'Batting pitch' : cond.runs < -0.05 ? 'Slow pitch' : 'Even pitch';
  const movement = cond.spin >= 3 ? ', turning' : cond.pace >= 3 ? ', seam movement' : '';
  return { cond, dew, text: `${strip.soil ? strip.soil + ' · ' : ''}${pitch}${movement} · ${dew ? 'evening dew' : 'dry evening'}` };
}

export function simulateMatch(m: MatchInput): MatchResult {
  const { rules: r } = m;
  const rnd = mulberry32(hash(m.seed));
  const weatherReport=forecast(m.seed,m.venue,r),{cond,dew}=weatherReport;
  const wear=Math.min(1,(m.wear??0)/8);
  cond.spin+=wear*2;cond.runs-=wear*.018;
  const text=weatherReport.text+(wear>=.6?' · Worn surface':'');
  const homeWinsToss = rnd() < 0.5;
  const captain = homeWinsToss ? m.home : m.away;
  const chase = !captain.toss || captain.toss === 'auto' ? dew || cond.pace > cond.spin || cond.runs > 0.03 : captain.toss === 'field';
  const homeBatsFirst = homeWinsToss !== chase;
  const [first, second] = homeBatsFirst ? [m.home, m.away] : [m.away, m.home];
  const edge = (s: Side) => (!m.neutral && s === m.home ? r.match.homeSkill * ground(m.venue).crowd : 0);

  const a = playInnings({ feed: m.feed, rnd, bat: first, bowl: second, batEdge: edge(first), bowlEdge: edge(second), cond, target: null, r, boost: m.boost ?? {} });
  const weather = r.rain ? mulberry32(hash(m.seed + 'rain'))() : 1;
  if (weather < 0.02 && !m.knockout) {
    const idle: Innings = {
      teamId: second.teamId,
      runs: 0,
      wkts: 0,
      balls: 0,
      extras: 0,
      phases: a.phases.map(() => ({ runs: 0, wkts: 0, balls: 0 })),
      bat: [],
      bowl: [],
    };
    const abandoned: MatchResult = {
      innings: [a, idle],
      winner: first.teamId,
      margin: 'No result',
      superOver: null,
      best: '',
      conditions: text + ' · Chase washed out',
    };
    abandoned.best = bestPlayer(abandoned);
    abandoned.winner = 'NR';
    return abandoned;
  }
  // Innings break: each side may use its Impact Player.
  const impact: ImpactSwap[] = [];
  const x1 = impactSwap(first, 'bowler', r, cond.spin - cond.pace - (dew ? 3 : 0)),
    x2 = impactSwap(second, 'batter', r, 0, (a.runs + 1) / r.season.maxOvers);
  if (x1) impact.push(x1.swap);
  if (x2) impact.push(x2.swap);
  const first2 = x1?.side ?? first, second2 = x2?.side ?? second;
  const edge2 = (s: Side) => (s.teamId === m.home.teamId ? edge(m.home) : 0);

  const overs = weather < 0.02 ? r.season.maxOvers : weather < 0.05 ? 10 : weather < 0.1 ? 15 : r.season.maxOvers;
  const reduced = overs < r.season.maxOvers;
  const interruption=!m.knockout&&r.season.maxOvers===20&&weather>=.1&&weather<.125?[5,10,15][Math.floor((weather-.1)*120)]:undefined
  let par = reduced ? standardPar(a.runs,overs) : a.runs;
  const powerplay = Math.round(r.match.phases[0]!.toOver * overs / r.season.maxOvers);
  const chaseRules = reduced
    ? {
        ...r,
        season: { ...r.season, maxOvers: overs, maxOversPerBowler: overs / 5 },
        match: {
          ...r.match,
          phases: r.match.phases.map((p, i) => ({
            ...p,
            fromOver: [1, powerplay + 1, 0.8 * overs + 1][i]!,
            toOver: [powerplay, 0.8 * overs, overs][i]!,
          })),
        },
      }
    : r;
  const b = playInnings({
    stopAt:interruption,feed: m.feed,
    rnd,
    bat: second2,
    bowl: first2,
    batEdge: edge2(second2),
    bowlEdge: edge2(first2),
    cond: dew ? { runs: cond.runs + 0.04, spin: cond.spin - 4, pace: cond.pace - 1 } : cond,
    target: par + 1,
    r: chaseRules,
    boost: m.boost ?? {},
  });

  const washed=interruption!==undefined&&b.balls===interruption*6&&b.wkts<10&&b.runs<=a.runs
  if(washed)par=interruptedPar(a.runs,interruption,b.wkts)
  let winner: TeamId, margin: string, so: MatchResult['superOver'] = null;
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  if(washed&&b.runs!==par){winner=b.runs>par?second.teamId:first.teamId;margin=plural(Math.abs(b.runs-par),'run')+' (D/L Standard)'}
  else if (b.runs > par) { winner = second.teamId; margin = `${plural(10 - b.wkts, 'wicket')}, ${plural(overs * 6 - b.balls, 'ball')} left`; }
  else if (par > b.runs) { winner = first.teamId; margin = plural(par - b.runs, 'run'); }
  else {
    const s = superOver(rnd, [first2, second2], r, m.feed);
    winner = s.winner === 0 ? first.teamId : second.teamId;
    margin = `super over${s.note ? `, ${s.note}` : ''}`;
    so = { runs: s.runs, note: s.note };
  }
  const conditions = `${text}. ${captain.teamId} won the toss and chose to ${chase ? 'field' : 'bat'}`;
  const result: MatchResult = { innings: [a, b], winner, margin, superOver: so, best: '', conditions, impact };
  if(washed){
    result.rain={overs:interruption,par}
    result.conditions+=' · Rain stopped play after '+interruption+' overs · D/L Standard par '+par
  }
  if (reduced) {
    result.rain = { overs, par };
    result.conditions +=
      ' · Rain delay, revised target ' + (par + 1) + ' in ' + overs + ' overs (D/L Standard)';
  }
  if (weather < 0.02) result.conditions += ' · Original day washed out, played on reserve day';
  result.best = bestPlayer(result);
  return result;
}

/** Runs and wickets on one scale, used for player of the match and form. */
export function impacts(m: MatchResult): Map<string, number> {
  const out = new Map<string, number>();
  const add = (id: string, n: number) => out.set(id, (out.get(id) ?? 0) + n);
  const [a, b] = m.innings;
  const rpb = (a.runs + b.runs) / Math.max(1, a.balls + b.balls);
  for (const i of m.innings) {
    for (const x of i.bat) if (x.b || x.how) add(x.id, x.r + (x.r - x.b * rpb) * 0.6 - (x.how && x.r < 10 ? 4 : 0));
    for (const x of i.bowl) add(x.id, x.w * 21 + (x.b * rpb - x.r) * 0.9);
  }
  return out;
}
function bestPlayer(m: MatchResult): string {
  const score = impacts(m);
  const winners = m.innings.find((i) => i.teamId === m.winner)!, losers = m.innings.find((i) => i.teamId !== m.winner)!;
  const onWinningSide = new Set([...winners.bat.map((x) => x.id), ...losers.bowl.map((x) => x.id)]);
  return [...score].map(([id, s]) => [id, s + (onWinningSide.has(id) ? 15 : 0)] as const).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))[0]![0];
}

export function overPreference(schedule:Side['overs'],over:number,id:string){const pair=schedule?.[String(over)];return pair?.[0]===id?500:pair?.[1]===id?250:0}

export function fieldPlan(side:Side,phase:number,pressure:boolean,powerEnd=0.3){
const captain=side.xi.find(p=>p.id===side.skipper?.id);
if(captain&&side.skipper?.style==='Attack')return 1
if(captain&&side.skipper?.style==='Contain')return -1
const leader=captain?attributes(captain).leadership:Math.max(...side.xi.map(p=>attributes(p).leadership));
return leader<75?0:phase>.75||pressure?-1:phase<powerEnd?1:0
}

// ICC D/L Standard, zero wickets lost at the innings break. Resource units are tenths of a percent.
// https://images.icc-cricket.com/image/upload/prd/orlbya4cqyhqaceje3b2.pdf#page=12
export function standardPar(score:number,overs:number){return Math.floor(score*(overs===10?321:overs===15?452:566)/566)}

// Resources remaining at interruption by wickets lost, in tenths of a percent.
// ICC Standard Edition table, pages 12–13, for an initially full 20-over chase.
export function interruptedPar(score:number,played:number,wickets:number){
 const remaining:Record<number,number[]>={5:[452,441,426,405,376,335,278,202,118,47],10:[321,316,308,298,283,261,228,179,114,47],15:[172,170,168,165,161,154,143,125,94,46]}
 const unused=remaining[played]?.[wickets]
 if(unused===undefined)throw new RangeError('Unsupported interruption')
 return Math.floor(score*(566-unused)/566)
}
