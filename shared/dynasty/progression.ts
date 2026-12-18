/**
 * How ratings move between seasons. A player's batting and bowling ratings move on how he actually played, measured against
 * what his rating led everyone to expect that season, then the age curve applies on top. Everything is seeded.
 *
 * Performance per ball faced: runs above the league rate, less a run cost for each dismissal above the league rate.
 * Performance per ball bowled: runs saved against the league rate, plus the same value for each wicket above the rate.
 * Each season the league's own numbers fix what a rating is worth (a weighted straight-line fit of performance on rating),
 * so "beating expectations" means beating players of the same rating that year, and the league never drifts as a whole.
 */
import { careerDrift, circuitForm } from './development.ts';
import { hash, mulberry32 } from '../rng.ts';
import type { DynastyRules } from './rules.ts';
import { developSkills, rating } from './profile.ts';
import { overall } from './lineup.ts';
import type { DPlayer, Progress, SeasonStats } from './types.ts';

/** What a dismissal costs, in runs. */
const OUT_COST = 7;

export interface SeasonNorms {
  rpb: number; opb: number; cpb: number; wpb: number;
  /** Batting and bowling: performance per ball at the mean rating, and per rating point. */
  bat: { mx: number; my: number; slope: number }; bowl: { mx: number; my: number; slope: number };
}

const batValue = (s: SeasonStats, n: SeasonNorms) => (s.runs - n.rpb * s.balls - OUT_COST * (s.outs - n.opb * s.balls)) / s.balls;
const bowlValue = (s: SeasonStats, n: SeasonNorms) => (n.cpb * s.bowlBalls - s.conceded + OUT_COST * (s.wkts - n.wpb * s.bowlBalls)) / s.bowlBalls;

/** The league's rates and the rating-to-performance line for one season. */
export function seasonNorms(players: readonly DPlayer[], season: number): SeasonNorms {
  const rows = players.flatMap((p) => { const s = p.seasons.find((x) => x.season === season); return s ? [{ p, s }] : []; });
  const sum = (f: (s: SeasonStats) => number) => rows.reduce((t, x) => t + f(x.s), 0);
  const balls = Math.max(1, sum((s) => s.balls)), bowled = Math.max(1, sum((s) => s.bowlBalls));
  const base = { rpb: sum((s) => s.runs) / balls, opb: sum((s) => s.outs) / balls, cpb: sum((s) => s.conceded) / bowled, wpb: sum((s) => s.wkts) / bowled };
  const n = { ...base, bat: { mx: 75, my: 0, slope: 0.0135 }, bowl: { mx: 75, my: 0, slope: 0.013 } };
  const fit = (pts: { x: number; y: number; w: number }[], fallback: SeasonNorms['bat']) => {
    const w = pts.reduce((t, p) => t + p.w, 0);
    if (pts.length < 12 || w <= 0) return fallback;
    const mx = pts.reduce((t, p) => t + p.w * p.x, 0) / w, my = pts.reduce((t, p) => t + p.w * p.y, 0) / w;
    const vx = pts.reduce((t, p) => t + p.w * (p.x - mx) ** 2, 0);
    const slope = vx > 0 ? pts.reduce((t, p) => t + p.w * (p.x - mx) * (p.y - my), 0) / vx : fallback.slope;
    // A season too small or odd to show that better players do better keeps the usual slope.
    return { mx, my, slope: slope > 0.004 ? slope : fallback.slope };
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
export function progress(p: DPlayer, season: number, seed: string, n: SeasonNorms, r: DynastyRules, academy = 0): { bat: number; bowl: number; change: Progress; profile: DPlayer['profile'] } {
  const d = r.development, ovr = overall(p);
  const s = p.seasons.find((x) => x.season === season);
  const age = p.age + 1;
  const time = Math.min(1, (s?.m ?? 0) / d.fullPlayingTimeMatches);
  const drift = d.curve.find((c) => age <= c.maxAge)!.drift;
  const rnd = (k: string) => { const g = mulberry32(hash(`${seed}|${season}|dev|${p.id}|${k}`)); return g(); };
  const sens = band(d.sensitivity, ovr).k;
  const cap = band(d.maxStepBy, ovr).step;
  const above = s ? aboveRating(p, s, n) : { bat: null, bowl: null };
  const batMain = p.role === 'BAT' || p.role === 'WK' || p.role === 'AR', bowlMain = p.role !== 'BAT' && p.role !== 'WK';
  const parts = { perf: 0, age: 0 };
  const talent = { ...p.profile.talent };
  const path = careerDrift(p, season, seed);
  const domesticForm = !p.contract && p.domestic?.length ? circuitForm(p.domestic) : 0;

  const step = (now: number, key: 'bat' | 'bowl', main: boolean) => {
    if (!now) return { to: 0, perf: 0, age: 0 };
    const room = p.potential - Math.max(p.bat, p.bowl);
    // The age curve: growth needs games and headroom (benched players improve slowly); decline is a little slower for regulars.
    let ageMove = drift > 0 ? drift * (0.12 + 0.88 * time) * (room > 0 ? Math.min(1.4, 0.5 + room / 10) : 0.1) : drift * (1.1 - 0.25 * time);
    ageMove += (rnd(key) + rnd(`${key}2`) - 1) * d.spread;
    // Performance: rating points above or below his rating, trusted more the more he played.
    const sample = key === 'bat' ? (s?.balls ?? 0) : (s?.bowlBalls ?? 0);
    const x = above[key];
    let perf = x === null ? 0 : x * (sample / (sample + d.perfShrinkBalls)) * d.perfWeight * sens;
    ageMove += (path + (room > 0 && !p.contract && age <= 28 ? .65 : 0)) * (p.contract ? .2 + .8 * time : .65);
    if (main) perf += domesticForm;
    if (!main) { perf *= 0.5; ageMove *= 0.5; }
    if (main && p.age <= 25 && room > 0) ageMove += time * academy * 0.65;
    // Observations update the estimate. Only training and aging change underlying ability.
    const correction = (talent[key] - now) * 0.18 * sample / (sample + d.perfShrinkBalls);
    talent[key] = Math.min(d.maxRating, rating(talent[key] + ageMove));
    const move = Math.max(-cap, Math.min(cap, perf + correction + ageMove));
    const to = Math.round(Math.max(Math.min(now, main ? d.minRating : 5), Math.min(d.maxRating, now + move)) * 10) / 10;
    return { to, perf, age: ageMove };
  };
  const b = step(p.bat, 'bat', batMain), w = step(p.bowl, 'bowl', bowlMain);
  const weight = (main: boolean) => (main ? 1 : 0.3);
  parts.perf = (b.perf * weight(batMain) + w.perf * weight(bowlMain)) / (weight(batMain) + weight(bowlMain));
  parts.age = (b.age * weight(batMain) + w.age * weight(bowlMain)) / (weight(batMain) + weight(bowlMain));
  const to = overall({ role: p.role, bat: b.to, bowl: w.to });
  return { bat: b.to, bowl: w.to, profile: developSkills(p, b.to, w.to, talent), change: { season, from: ovr, to, why: reason(p, s, to - ovr, parts, time, age) + (domesticForm ? (domesticForm > 0 ? ' Strong domestic season.' : ' Quiet domestic season.') : '') } };
}

function reason(p: DPlayer, s: SeasonStats | undefined, delta: number, parts: { perf: number; age: number }, time: number, age: number): string {
  const sign = delta > 0 ? `+${delta}` : delta < 0 ? `${delta}` : 'No change';
  const show = { bat: p.role !== 'PACE' && p.role !== 'SPIN', bowl: p.role !== 'BAT' && p.role !== 'WK' };
  const line = statLine(s, show);
  const notes: string[] = [];
  if (Math.abs(parts.perf) >= 0.6) notes.push(parts.perf > 0 ? 'beat what his rating promised' : 'below what his rating promised');
  if (parts.age <= -0.8) notes.push(delta > 0 ? `despite turning ${age}` : `age ${age}`);
  else if (parts.age >= 1 && time >= 0.5) notes.push(delta < 0 ? `despite being ${age} and a regular` : `age ${age}, a regular, still improving`);
  else if (parts.age > 0 && time < 0.3) notes.push('too few games to improve much');
  if (!s?.m) return `${sign}: did not play in the IPL${notes.length ? `, ${notes.join(', ')}` : ''}`;
  return `${sign} after ${line}${notes.length ? ` (${notes.join('; ')})` : ''}`;
}
