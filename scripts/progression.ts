/**
 * Plays whole all-AI dynasties and checks that ratings mean something:
 *   - rating still predicts results (better-rated players have better stats on average)
 *   - players who beat what their rating promised rise next season, those who fall short drop
 *   - the best players move slowly, lesser ones move more, and some low-rated players really do rise
 *   - no season's move passes the cap
 * Uses only the recorded rating each season was played at and the season stats, so it can be run on any version.
 *
 *   npx tsx scripts/progression.ts [seeds=3] [last season=2035]
 */
import { playTo, newLeague } from '../tests/dynasty-helpers.ts';
import { overall } from '../shared/dynasty/lineup.ts';
import type { DPlayer, League, SeasonStats } from '../shared/dynasty/types.ts';

const seeds = Number(process.argv[2] ?? 3), last = Number(process.argv[3] ?? 2035);
const leagues: League[] = [];
for (let i = 0; i < seeds; i++) {
  const t = Date.now();
  leagues.push(playTo(last, newLeague(`prog-${i}`)));
  console.error(`seed prog-${i}: ${((Date.now() - t) / 1000).toFixed(0)}s`);
}

interface Row { seed: string; p: DPlayer; season: number; rating: number; next: number | null; s: SeasonStats; bat: boolean }
const rows: Row[] = [];
for (const l of leagues) for (const p of Object.values(l.players)) {
  const at = new Map(p.ratings);
  for (const s of p.seasons) {
    const rating = at.get(s.season);
    if (rating === undefined) continue;
    const next = at.get(s.season + 1) ?? (s.season === l.season && p.retired === null ? overall(p) : null);
    rows.push({ seed: l.seed, p, season: s.season, rating, next, s, bat: p.role === 'BAT' || p.role === 'WK' || (p.role === 'AR' && p.bat >= p.bowl) });
  }
}

// League rates per season, for a per-ball value that does not depend on batting position.
const rate = new Map<string, { rpb: number; opb: number; cpb: number; wpb: number }>();
for (const l of leagues) for (let y = 2027; y <= last; y++) {
  const ss = rows.filter((r) => r.season === y && r.seed === l.seed).map((r) => r.s);
  const sum = (f: (s: SeasonStats) => number) => ss.reduce((t, s) => t + f(s), 0);
  rate.set(`${l.seed}|${y}`, { rpb: sum((s) => s.runs) / sum((s) => s.balls), opb: sum((s) => s.outs) / sum((s) => s.balls), cpb: sum((s) => s.conceded) / sum((s) => s.bowlBalls), wpb: sum((s) => s.wkts) / sum((s) => s.bowlBalls) });
}
const seedOf = (r: Row) => r.seed;
const batV = (r: Row) => { const k = rate.get(`${seedOf(r)}|${r.season}`)!; return (r.s.runs - k.rpb * r.s.balls - 7 * (r.s.outs - k.opb * r.s.balls)) / r.s.balls; };
const bowlV = (r: Row) => { const k = rate.get(`${seedOf(r)}|${r.season}`)!; return (k.cpb * r.s.bowlBalls - r.s.conceded + 7 * (r.s.wkts - k.wpb * r.s.bowlBalls)) / r.s.bowlBalls; };

const bands: [string, number, number][] = [['85+', 85, 99], ['80-84', 80, 84], ['75-79', 75, 79], ['70-74', 70, 74], ['65-69', 65, 69], ['<65', 0, 64]];
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const f = (n: number, d = 1) => (Number.isFinite(n) ? n.toFixed(d) : '-');

console.log(`\n${leagues.length} dynasties, 2027 to ${last}, ${rows.length} player-seasons\n`);
console.log('Does rating predict results? Average season by rating band:');
console.log('band    | batters: n  runs/inn  SR    avg   | bowlers: n  wkts/m  econ  avg');
for (const [name, lo, hi] of bands) {
  const bat = rows.filter((r) => r.bat && r.rating >= lo && r.rating <= hi && r.s.balls >= 60);
  const bowl = rows.filter((r) => (r.p.role === 'PACE' || r.p.role === 'SPIN' || (r.p.role === 'AR' && r.p.bowl > r.p.bat)) && r.rating >= lo && r.rating <= hi && r.s.bowlBalls >= 60);
  const tot = (xs: Row[], k: keyof SeasonStats) => xs.reduce((t, r) => t + (r.s[k] as number), 0);
  console.log(`${name.padEnd(7)} | ${String(bat.length).padStart(10)}  ${f(tot(bat, 'runs') / tot(bat, 'inn')).padStart(8)}  ${f((tot(bat, 'runs') / tot(bat, 'balls')) * 100, 0).padStart(4)}  ${f(tot(bat, 'runs') / tot(bat, 'outs')).padStart(5)}  | ${String(bowl.length).padStart(10)}  ${f(tot(bowl, 'wkts') / tot(bowl, 'm'), 2).padStart(6)}  ${f((tot(bowl, 'conceded') / tot(bowl, 'bowlBalls')) * 6, 2).padStart(5)}  ${f(tot(bowl, 'conceded') / tot(bowl, 'wkts')).padStart(4)}`);
}

function spearman(xs: number[], ys: number[]): number {
  const rank = (v: number[]) => { const o = v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]); const r = new Array(v.length); o.forEach(([, i], k) => (r[i] = k)); return r as number[]; };
  const a = rank(xs), b = rank(ys), n = xs.length, ma = mean(a), mb = mean(b);
  const cov = a.reduce((t, x, i) => t + (x - ma) * (b[i]! - mb), 0);
  return n ? cov / Math.sqrt(a.reduce((t, x) => t + (x - ma) ** 2, 0) * b.reduce((t, x) => t + (x - mb) ** 2, 0)) || 0 : 0;
}
const batRows = rows.filter((r) => r.bat && r.s.balls >= 60), bowlRows = rows.filter((r) => !r.bat && r.s.bowlBalls >= 60);
console.log(`\nRank correlation, rating v per-ball value: batting ${f(spearman(batRows.map((r) => r.rating), batRows.map(batV)), 2)}, bowling ${f(spearman(bowlRows.map((r) => r.rating), bowlRows.map(bowlV)), 2)}`);

// Performance against expectation: residual from a straight line of value on rating, per season.
function residuals(list: Row[], v: (r: Row) => number): Map<Row, number> {
  const out = new Map<Row, number>();
  for (const seasonKey of new Set(list.map((r) => `${seedOf(r)}|${r.season}`))) {
    const g = list.filter((r) => `${seedOf(r)}|${r.season}` === seasonKey);
    const mx = mean(g.map((r) => r.rating)), my = mean(g.map(v));
    const b = g.reduce((t, r) => t + (r.rating - mx) * (v(r) - my), 0) / g.reduce((t, r) => t + (r.rating - mx) ** 2, 0);
    for (const r of g) out.set(r, (v(r) - (my + b * (r.rating - mx))) / b);
  }
  return out;
}
const res = new Map([...residuals(batRows, batV), ...residuals(bowlRows, bowlV)]);
const moved = [...res].filter(([r]) => r.next !== null && r.p.age <= 31);
const sorted = [...moved].sort((a, b) => a[1] - b[1]);
const q = Math.floor(sorted.length / 4);
const mv = (xs: typeof sorted) => mean(xs.map(([r]) => r.next! - r.rating));
console.log(`\nNext-season rating change (players 31 or under, regulars):`);
console.log(`  bottom quarter of performance against rating: ${f(mv(sorted.slice(0, q)), 2)}`);
console.log(`  middle half:                                  ${f(mv(sorted.slice(q, 3 * q)), 2)}`);
console.log(`  top quarter:                                  ${f(mv(sorted.slice(3 * q)), 2)}`);
console.log(`  correlation of performance and change: ${f(spearman(moved.map(([, x]) => x), moved.map(([r]) => r.next! - r.rating)), 2)}`);

console.log('\nHow much ratings move a season (players who played 5+ matches):');
const playing = rows.filter((r) => r.next !== null && r.s.m >= 5);
for (const [name, lo, hi] of bands) {
  const g = playing.filter((r) => r.rating >= lo && r.rating <= hi).map((r) => r.next! - r.rating);
  console.log(`  ${name.padEnd(6)} n ${String(g.length).padStart(4)}  mean ${f(mean(g), 2).padStart(5)}  mean size ${f(mean(g.map(Math.abs)), 2)}  biggest +${f(Math.max(0, ...g), 0)} / ${f(Math.min(0, ...g), 0)}`);
}

console.log('\nLow ratings are not a ceiling:');
const careers = leagues.flatMap((l) => Object.values(l.players).filter((p) => p.ratings.length >= 2).map((p) => ({ p, first: p.ratings[0]![1], best: Math.max(...p.ratings.map((x) => x[1]), p.retired === null ? overall(p) : 0) })));
const low = careers.filter((c) => c.first <= 68);
console.log(`  started at 68 or lower: ${low.length}; rose 5+: ${low.filter((c) => c.best - c.first >= 5).length}; rose 8+: ${low.filter((c) => c.best - c.first >= 8).length}; rose 12+: ${low.filter((c) => c.best - c.first >= 12).length}`);
const jumps = rows.filter((r) => r.next !== null && r.rating < 70 && r.next - r.rating >= 4);
console.log(`  seasons where a player under 70 jumped 4+: ${jumps.length}`);
for (const r of jumps.slice(0, 6)) console.log(`    ${r.p.name}, ${r.season}: ${r.rating} to ${r.next}. ${r.p.progress?.find((x) => x.season === r.season)?.why ?? ''}`);
const best = [...low].sort((a, b) => b.best - b.first - (a.best - a.first)).slice(0, 5);
for (const c of best) console.log(`    ${c.p.name}: ${c.first} to ${c.best} (${c.p.ratings.map((x) => x[1]).join(', ')})`);

console.log('\nAverage rating of the 120 best players each season (the league should not drift up or down):');
const years = Array.from({ length: last - 2026 }, (_, i) => 2027 + i);
console.log('  ' + years.map((y) => {
  const top = leagues.flatMap((l) => Object.values(l.players).flatMap((p) => { const r = p.ratings.find((x) => x[0] === y); return r ? [r[1]] : []; }).sort((a, b) => b - a).slice(0, 120));
  return `${y} ${f(mean(top))}`;
}).join(', '));
