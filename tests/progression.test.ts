import { describe, expect, it } from 'vitest';
import { beginOffseason, finishAuction } from '../shared/dynasty/league.ts';
import { overall } from '../shared/dynasty/lineup.ts';
import { aboveRating, seasonForm, seasonNorms } from '../shared/dynasty/progression.ts';
import { MIGRATIONS, openSave } from '../shared/dynasty/save.ts';
import type { DPlayer, League, SeasonStats } from '../shared/dynasty/types.ts';
import { newLeague, playSeason, playTo, runAuction } from './dynasty-helpers.ts';

const season = (seed: string) => { const l = newLeague(seed); return playSeason(finishAuction(l, runAuction(l))); };
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe('ratings after a season', () => {
  const l = season('prog-a');
  const norms = seasonNorms(Object.values(l.players), 2027);
  // Ratings during the season, and the change each player got for it.
  const rows = Object.values(l.players).flatMap((p) => {
    const c = p.progress.find((x) => x.season === 2027), s = p.seasons.find((x) => x.season === 2027);
    return c && s ? [{ p, c, s, d: c.to - c.from }] : [];
  });
  const rated = (p: DPlayer) => p.ratings.find((x) => x[0] === 2027)![1];

  it('give every active player a change with a reason built from what he did', () => {
    for (const p of Object.values(l.players).filter((x) => x.retired === null)) {
      const c = p.progress.find((x) => x.season === 2027);
      expect(c, p.name).toBeDefined();
      expect(c!.from).toBe(rated(p));
      expect(c!.to).toBe(overall(p));
      expect(c!.why).toMatch(/^(\+\d+|-\d+|No change)( after |: did not play)/);
    }
    const batter = rows.find((x) => x.p.role === 'BAT' && x.s.balls > 100)!;
    expect(batter.c.why).toMatch(new RegExp(`${batter.s.runs} runs at SR ${Math.round((batter.s.runs / batter.s.balls) * 100)}`));
    const bowler = rows.find((x) => x.p.role === 'PACE' && x.s.bowlBalls > 100)!;
    expect(bowler.c.why).toMatch(new RegExp(`${bowler.s.wkts} wickets?, economy ${((bowler.s.conceded / bowler.s.bowlBalls) * 6).toFixed(1)}`));
  });

  it('reward beating expectations and punish falling short', () => {
    // Batters and bowlers under 31 who played a full share, split by how far above their rating they performed.
    // Specialists only, so the rating they played at is exactly their batting or bowling rating.
    const main = rows.filter((x) => x.p.age <= 30 && x.s.m >= 8 && x.p.role !== 'AR').map((x) => {
      const a = aboveRating({ ...x.p, bat: rated(x.p), bowl: rated(x.p) }, x.s, norms);
      const perf = x.p.role === 'PACE' || x.p.role === 'SPIN' ? a.bowl : a.bat;
      return { ...x, perf: perf ?? 0 };
    }).sort((a, b) => a.perf - b.perf);
    const q = Math.floor(main.length / 4);
    const low = mean(main.slice(0, q).map((x) => x.d)), high = mean(main.slice(-q).map((x) => x.d));
    expect(high - low).toBeGreaterThan(1.5);
    expect(low).toBeLessThan(0.5);
  });

  it('keep every move within the cap for the player\'s rating, and move the best players least', () => {
    const cap = (from: number) => [...l.rules.development.maxStepBy].sort((a, b) => b.from - a.from).find((x) => from >= x.from)!.step;
    for (const x of rows) expect(Math.abs(x.d)).toBeLessThanOrEqual(cap(x.c.from) + 1);
    const size = (lo: number, hi: number) => mean(rows.filter((x) => x.c.from >= lo && x.c.from <= hi && x.s.m >= 5).map((x) => Math.abs(x.d)));
    expect(size(80, 99)).toBeLessThan(size(0, 74));
  });

  it('let regulars improve faster than young players stuck on the bench', () => {
    const young = Object.values(l.players).filter((p) => p.retired === null && p.age <= 23 && p.potential - rated(p) >= 6);
    const games = (p: DPlayer) => p.seasons.find((x) => x.season === 2027)?.m ?? 0;
    const change = (p: DPlayer) => p.progress.at(-1)!.to - p.progress.at(-1)!.from;
    const regulars = young.filter((p) => games(p) >= 10), benched = young.filter((p) => games(p) === 0);
    expect(regulars.length).toBeGreaterThan(2);
    expect(benched.length).toBeGreaterThan(2);
    expect(mean(regulars.map(change))).toBeGreaterThan(mean(benched.map(change)));
  });

  it('are seeded: the same dynasty gives the same changes', () => {
    const again = season('prog-a');
    for (const p of Object.values(l.players)) expect(again.players[p.id]!.progress).toEqual(p.progress);
  });

  it('do not move twice when the offseason begins', () => {
    const off = beginOffseason(l);
    for (const p of Object.values(l.players)) if (p.retired === null && off.players[p.id]!.retired === null) {
      expect(off.players[p.id]!.progress).toEqual(p.progress);
      expect(overall(off.players[p.id]!)).toBe(overall(p));
    }
  });
});

describe('season-long form', () => {
  it('swings lesser players more than the best', () => {
    const l = newLeague('form');
    const spread = (lo: number, hi: number) => {
      const xs = Object.values(l.players).filter((p) => overall(p) >= lo && overall(p) <= hi).map((p) => seasonForm(p, l.seed, 2027, l.rules));
      return Math.sqrt(mean(xs.map((x) => x * x)));
    };
    expect(spread(82, 99)).toBeLessThan(1.2);
    expect(spread(0, 69)).toBeGreaterThan(2.5);
  });
});

describe('over many seasons', () => {
  const l = playTo(2031, newLeague('prog-long'));
  const rows = Object.values(l.players).flatMap((p) => p.seasons.flatMap((s) => {
    const r = p.ratings.find((x) => x[0] === s.season);
    return r ? [{ p, s, rating: r[1] }] : [];
  }));
  const total = (xs: { s: SeasonStats }[], k: keyof SeasonStats) => xs.reduce((t, x) => t + (x.s[k] as number), 0);

  it('rating still predicts results: better-rated players have better stats on average', () => {
    const bat = (lo: number, hi: number) => { const g = rows.filter((x) => (x.p.role === 'BAT' || x.p.role === 'WK') && x.rating >= lo && x.rating <= hi && x.s.balls >= 60); return total(g, 'runs') / total(g, 'inn'); };
    const econ = (lo: number, hi: number) => { const g = rows.filter((x) => (x.p.role === 'PACE' || x.p.role === 'SPIN') && x.rating >= lo && x.rating <= hi && x.s.bowlBalls >= 60); return (total(g, 'conceded') / total(g, 'bowlBalls')) * 6; };
    expect(bat(82, 99)).toBeGreaterThan(bat(76, 81));
    expect(bat(76, 81)).toBeGreaterThan(bat(60, 75));
    expect(econ(82, 99)).toBeLessThan(econ(76, 81));
    expect(econ(76, 81)).toBeLessThan(econ(60, 75));
  });

  it('lets some low-rated players rise well above where they started', () => {
    const low = Object.values(l.players).filter((p) => p.ratings.length >= 3 && p.ratings[0]![1] <= 68);
    const rose = low.filter((p) => Math.max(...p.ratings.map((x) => x[1]), overall(p)) - p.ratings[0]![1] >= 6);
    expect(low.length).toBeGreaterThan(50);
    expect(rose.length).toBeGreaterThanOrEqual(3);
  });
});

describe('saves', () => {
  it('upgrade a version 5 save, and move last season\'s ratings once when the offseason begins', () => {
    const l = season('prog-save');
    // A version 5 save at the recap: no progress yet, ratings not moved.
    const old = structuredClone(l) as unknown as Record<string, unknown> & { players: Record<string, Record<string, unknown>>; rules: { development: Record<string, unknown> } };
    old.schema = 5;
    delete old.developed;
    for (const p of Object.values(old.players)) delete p.progress;
    old.rules.development = { ...old.rules.development, maxStep: 4 };
    const r = openSave(old, MIGRATIONS);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const up = r.league as League;
    expect(up.developed).toBe(2026);
    const off = beginOffseason(up);
    expect(off.developed).toBe(2027);
    const p = Object.values(off.players).find((x) => x.retired === null && x.seasons.length)!;
    expect(p.progress.map((x) => x.season)).toEqual([2027]);
  });
});
