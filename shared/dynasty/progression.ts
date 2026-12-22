/**
 * How ratings move between seasons. A player's batting and bowling ratings move on how he actually played, measured against
 * what his rating led everyone to expect that season, then the age curve applies on top. Everything is seeded.
 *
 * Performance per ball faced: runs above the league rate, less a run cost for each dismissal above the league rate.
 * Performance per ball bowled: runs saved against the league rate, plus the same value for each wicket above the rate.
 * Each season the league's own numbers fix what a rating is worth (a weighted straight-line fit of performance on rating),
 * so the comparison is with similarly rated players facing a similar mix of overs.
 */
import { agingRate, careerDrift, circuitForm } from './development.ts';
import { hash, mulberry32 } from '../rng.ts';
import type { DynastyRules } from './rules.ts';
import { developSkills, emptyPractice, rating } from './profile.ts';
import { overall } from './lineup.ts';
import type { DPlayer, Progress, SeasonStats } from './types.ts';

/** What a dismissal costs, in runs. */
const OUT_COST = 7;

export interface SeasonNorms {
  rpb: number; opb: number; cpb: number; wpb: number;
  context: Record<string,number>;
  /** Batting and bowling: performance per ball at the mean rating, and per rating point. */
  bat: { mx: number; my: number; slope: number }; bowl: { mx: number; my: number; slope: number };
}

const phases = ['Powerplay','Middle','Death'];

// Net run value per legal ball, with separate wicket costs for batters and bowlers.
// Weight each phase by this player's workload. Legacy matches without splits use the league mean.
function expected(s: SeasonStats, n: SeasonNorms, bat: boolean) {
  const total = bat ? s.balls : s.bowlBalls;
  const baseline = bat ? n.rpb - OUT_COST*n.opb : n.cpb - OUT_COST*n.wpb;
  let runs = total * baseline;
  for (const phase of phases) {
    const label = (bat ? 'Bat · ' : 'Bowl · ') + phase;
    const balls = s.splits?.[label]?.[0] ?? 0;
    runs += balls * ((n.context[label] ?? baseline) - baseline);
  }
  return runs;
}
const batValue = (s: SeasonStats,n: SeasonNorms) => (s.runs - OUT_COST*s.outs - expected(s,n,true))/s.balls;
const bowlValue = (s: SeasonStats,n: SeasonNorms) => (expected(s,n,false) - s.conceded + OUT_COST*s.wkts)/s.bowlBalls;

/** The league's rates and the rating-to-performance line for one season. */
export function seasonNorms(players: readonly DPlayer[], season: number): SeasonNorms {
  const rows = players.flatMap((p) => { const s = p.seasons.find((x) => x.season === season); return s ? [{ p, s }] : []; });
  const sum = (f: (s: SeasonStats) => number) => rows.reduce((t, x) => t + f(x.s), 0);
  const balls = Math.max(1, sum((s) => s.balls)), bowled = Math.max(1, sum((s) => s.bowlBalls));
  const base = { rpb: sum((s) => s.runs) / balls, opb: sum((s) => s.outs) / balls, cpb: sum((s) => s.conceded) / bowled, wpb: sum((s) => s.wkts) / bowled };
  const context: Record<string,number> = {};
  const labels = [...phases.flatMap(phase => ['Bat · '+phase,'Bowl · '+phase]),'Bat · vs pace','Bat · vs spin'];
  for (const key of labels) {
    const count = sum(s=>s.splits?.[key]?.[0] ?? 0);
    if (count < 120) continue;
    const runs = sum(s=>s.splits?.[key]?.[1] ?? 0);
    const wickets = sum(s=>s.splits?.[key]?.[2] ?? 0);
    context[key]=(runs-OUT_COST*wickets)/count;
  }
  const n = { ...base, context, bat: { mx: 75, my: 0, slope: 0.0135 }, bowl: { mx: 75, my: 0, slope: 0.013 } };
  const fit = (pts: { x: number; y: number; w: number }[], fallback: SeasonNorms['bat']) => {
    const w = pts.reduce((t, p) => t + p.w, 0);
    if (pts.length < 12 || w <= 0) return fallback;
    const mx = pts.reduce((t, p) => t + p.w * p.x, 0) / w, my = pts.reduce((t, p) => t + p.w * p.y, 0) / w;
    const vx = pts.reduce((t, p) => t + p.w * (p.x - mx) ** 2, 0);
    const slope = vx > 0 ? pts.reduce((t, p) => t + p.w * (p.x - mx) * (p.y - my), 0) / vx : fallback.slope;
    // Regularize noisy fits so a weak seasonal relationship cannot multiply every player's adjustment.
    const measured = Math.max(.008,Math.min(.024,slope));
    return { mx, my, slope: measured * .7 + fallback.slope * .3 };
  };
  n.bat = fit(rows.filter((x) => x.s.balls >= 30).map((x) => ({ x: x.p.bat, y: batValue(x.s, n), w: x.s.balls })), n.bat);
  n.bowl = fit(rows.filter((x) => x.s.bowlBalls >= 36).map((x) => ({ x: x.p.bowl, y: bowlValue(x.s, n), w: x.s.bowlBalls })), n.bowl);
  return n;
}

/** Rating points above (or below) his rating that a player batted or bowled at this season. */
export function aboveRating(p: DPlayer, s: SeasonStats, n: SeasonNorms): { bat: number | null; bowl: number | null } {
  return {
    bat: s.balls ? (batValue(s, n) - (n.bat.my + n.bat.slope * (p.bat - n.bat.mx))) / n.bat.slope : null,
    bowl: s.bowlBalls ? (bowlValue(s, n) - (n.bowl.my + n.bowl.slope * (p.bowl - n.bowl.mx))) / n.bowl.slope : null,
  };
}

type Discipline = 'bat' | 'bowl';
const clamp = (n:number, limit:number) => Math.max(-limit,Math.min(limit,n));

/** Previous seasons can reinforce or temper a fresh signal, never create another year of gains on their own. */
function recentEvidence(p: DPlayer, season: number, prior: readonly SeasonNorms[], key: Discipline, signal: number) {
  let confirmation = 0;
  for (const [i,n] of prior.entries()) {
    const s = p.seasons.find(row => row.season === season-i-1);
    if (!s) continue;
    const sample = key === 'bat' ? s.balls : s.bowlBalls;
    if (sample < 48) continue;
    const previous = aboveRating(p,s,n)[key] ?? 0;
    confirmation += clamp(previous/12,1)*Math.sign(signal)*Math.min(1,sample/160)*(i===0 ? .18 : .08);
  }
  return confirmation;
}

/** Credit a specialty for beating the situational benchmark beyond the player's general performance. */
function specialties(s: SeasonStats | undefined, n: SeasonNorms) {
  const out = emptyPractice();
  if (!s?.splits) return out;
  const labels = {powerplay:'Bat · Powerplay',spin:'Bat · vs spin',pace:'Bat · vs pace',death:'Bowl · Death'};
  for (const k of Object.keys(labels) as (keyof typeof labels)[]) {
    const key = labels[k], split = s.splits[key], baseline = n.context[key];
    if (!split || baseline === undefined || split[0] < 12) continue;
    const [balls,runs,wickets] = split;
    const batting = k !== 'death';
    const total = batting ? s.balls : s.bowlBalls;
    if (total < balls) continue;
    const rate = ((runs - OUT_COST*wickets)/balls - baseline)*(batting ? 1 : -1);
    const general = batting ? batValue(s,n) : bowlValue(s,n);
    out[k] = clamp(rate-general,.45)*5 * balls/(balls+72);
  }
  return out;
}

const band = <T extends { from: number }>(list: readonly T[], x: number): T => [...list].sort((a, b) => b.from - a.from).find((b) => x >= b.from) ?? list[list.length - 1]!;

/**
 * A seeded lift or dip a player carries through one season's matches. Small for the best players, who perform close to
 * their rating most games; wider for lesser ones, and leaning upward for young players with room to grow. It is how a
 * breakout season happens: the player really does play better, and his rating then follows what he did.
 */
export function seasonForm(p: DPlayer, seed: string, season: number, r: DynastyRules): number {
  const d = r.development, ovr = overall(p);
  const rnd = mulberry32(hash(`${seed}|${season}|season-form|${p.id}`));
  const z = (rnd() + rnd() + rnd() - 1.5) * 2; // roughly normal, sd 1
  const lean = p.age <= 27 ? Math.min(1.5, Math.max(0, (p.potential - ovr) * 0.08)) : 0;
  return Math.round((z * band(d.seasonForm, ovr).sd + lean) * 10) / 10;
}

const sr = (s: SeasonStats) => (s.balls ? Math.round((s.runs / s.balls) * 100) : 0);
const econ = (s: SeasonStats) => (s.bowlBalls ? ((s.conceded / s.bowlBalls) * 6).toFixed(1) : '-');

/** A short line on what the player did, for the reason. */
function statLine(s: SeasonStats | undefined, show: { bat: boolean; bowl: boolean }): string {
  if (!s || !s.m) return 'did not play';
  const bits: string[] = [];
  if (show.bat && s.balls) bits.push(`${s.runs} runs at SR ${sr(s)}${s.outs ? `, avg ${(s.runs / s.outs).toFixed(0)}` : ''}`);
  if (show.bowl && s.bowlBalls) bits.push(`${s.wkts} ${s.wkts === 1 ? 'wicket' : 'wickets'}, economy ${econ(s)}`);
  return bits.length ? bits.join(' and ') : `${s.m} ${s.m === 1 ? 'match' : 'matches'}`;
}

/**
 * One player's move for the season just played. Returns the new batting and bowling ratings and the record of the change.
 * `season` is the season that was played; the player turns a year older in the offseason that follows, and the age curve
 * uses that age.
 */
export function progress(p: DPlayer, season: number, seed: string, n: SeasonNorms, r: DynastyRules, academy = 0, prior: readonly SeasonNorms[] = [], loanGames=0): { bat: number; bowl: number; change: Progress; profile: DPlayer['profile'] } {
  const d = r.development, ovr = overall(p);
  const s = p.seasons.find((x) => x.season === season);
  const age = p.age + 1;
  const time = Math.min(1, (s?.m ?? 0) / d.fullPlayingTimeMatches);
  const rnd = (k: string) => { const g = mulberry32(hash(`${seed}|${season}|dev|${p.id}|${k}`)); return g(); };
  const sens = band(d.sensitivity, ovr).k;
  const cap = band(d.maxStepBy, ovr).step;
  const above = s ? aboveRating(p, s, n) : { bat: null, bowl: null };
  const batMain = p.role === 'BAT' || p.role === 'WK' || p.role === 'AR', bowlMain = p.role !== 'BAT' && p.role !== 'WK';
  const parts = { perf: 0, age: 0 };
  const talent = { ...p.profile.talent };
  const path = careerDrift(p, season, seed);
  const domestic = !p.contract && p.domestic?.length ? p.domestic : undefined;

  // A full domestic circuit offers useful practice but less development than regular IPL starts.
  const domesticGames = domestic?.reduce((sum,line)=>sum+line.games,0) ?? 0;
  const domesticTraining = age <= 28 ? Math.min(1.2, domesticGames * .05) : 0;

  const step = (now: number, key: 'bat' | 'bowl', main: boolean) => {
    if (!now) return { to: 0, perf: 0, age: 0, grade:undefined };
    const sample = key === 'bat' ? (s?.balls ?? 0) : (s?.bowlBalls ?? 0);
    const drift = agingRate(p,key,seed,r);
    const target = d.fullPlayingTimeMatches * (key === 'bat' ? 15 : 18);
    const workload = Math.min(1,sample/target);
    // A substitute appearance is useful, but does not count as four overs of bowling.
    const reps = Math.min(1,.15*time + .85*workload + .6*loanGames/d.fullPlayingTimeMatches);
    const room = Math.max(0,p.potential - Math.max(p.bat,p.bowl));
    const growth = Math.min(1.32,.25 + room/10);
    let ageMove = drift > 0 ? drift * (.10 + .90*reps) * growth : drift * (1.05 - .20*reps);
    ageMove += (rnd(key) + rnd(key+'2') - 1) * d.spread * (.45 + .55*reps);
    const x = above[key];
    const reliability = sample / (sample + d.perfShrinkBalls);
    const trend = x === null ? 0 : recentEvidence(p,season,prior,key,x);
    // Bound the rate difference before weighting. A six off one ball or a first-ball duck
    // is weak evidence, no matter how extreme the extrapolated full-season rate looks.
    let perf = x === null ? 0 : clamp(x,24) * reliability * d.perfWeight * sens * (1+trend);
    perf *= Math.min(1,sample/48);
    ageMove += (path + (room > 0 ? domesticTraining : 0)) * (p.contract ? .12 + .88*reps : .65);
    if (main && domestic) perf += circuitForm(domestic,key);
    if (!main) { perf *= 0.5; ageMove *= 0.5; }
    const coaching = main && p.age <= 25 && room > 0 ? reps * academy * .55 : 0;
    const natural = clamp(ageMove,cap);
    const focus = p.training?.focus;
    const practiceTarget =
      focus === 'Weakness'
        ? p.bowl && p.bowl < p.bat
          ? 'bowl'
          : 'bat'
        : focus === 'Batting'
          ? 'bat'
          : focus === 'Bowling'
            ? 'bowl'
            : '';
    ageMove += coaching + (practiceTarget === key ? 0.8 * reps : 0);
    // Observations update the estimate. Only training and aging change underlying ability.
    const correction = (talent[key] - now) * .32 * reliability;
    // A short hot streak can change the public estimate, but cannot create permanent skill.
    ageMove = clamp(ageMove,cap);
    talent[key] = Math.min(d.maxRating, rating(talent[key] + ageMove));
    // Account for the season cap when reporting the academy's actual marginal contribution.
    const bounded = (x:number) => Math.round(Math.max(Math.min(now,main ? d.minRating : 5),Math.min(d.maxRating,now+clamp(x,cap)))*10)/10;
    const to = bounded(ageMove + perf + correction);
    const withoutCoaching = bounded(natural + perf + correction);
    const development = Math.round((bounded(natural)-now)*10)/10;
    const grade = { from:now, to, development, coaching:Math.round((to-withoutCoaching)*10)/10 };
    return { to, perf, age:ageMove, grade };
  };
  const b = step(p.bat, 'bat', batMain), w = step(p.bowl, 'bowl', bowlMain);
  const battingShare = p.role === 'AR' ? (p.bat >= p.bowl ? .62 : .38) : batMain ? 1 : 0;
  parts.perf = b.perf*battingShare + w.perf*(1-battingShare);
  parts.age = b.age*battingShare + w.age*(1-battingShare);
  const to = overall({ role: p.role, bat: b.to, bowl: w.to });
  const why = reason(p,s,to-ovr,parts,time,age) + (domestic ? ' Domestic form included.' : '');
  const change = {season,from:ovr,to,why,bat:b.grade,bowl:w.grade};
  return {bat:b.to,bowl:w.to,profile:developSkills(p,b.to,w.to,talent,specialties(s,n)),change};
}

function reason(p: DPlayer, s: SeasonStats | undefined, delta: number, parts: { perf: number; age: number }, time: number, age: number): string {
  const sign = delta > 0 ? `+${delta}` : delta < 0 ? `${delta}` : 'No change';
  const show = { bat: p.role !== 'PACE' && p.role !== 'SPIN', bowl: p.role !== 'BAT' && p.role !== 'WK' };
  const line = statLine(s, show);
  const notes: string[] = [];
  if (Math.abs(parts.perf) >= 0.6) notes.push(parts.perf > 0 ? 'above expectations for his role' : 'below expectations for his role');
  if (parts.age <= -0.8) notes.push(delta > 0 ? `despite turning ${age}` : `age ${age}`);
  else if (parts.age >= 1 && time >= 0.5) notes.push(delta < 0 ? `despite being ${age} and a regular` : `age ${age}, a regular, still improving`);
  else if (parts.age > 0 && time < 0.3) notes.push('too few games to improve much');
  if (!s?.m) return `${sign}: did not play in the IPL${notes.length ? `, ${notes.join(', ')}` : ''}`;
  return `${sign} after ${line}${notes.length ? ` (${notes.join(', ')})` : ''}`;
}
