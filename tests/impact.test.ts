import { describe, expect, it } from 'vitest';
import { TEAM_IDS } from '../shared/data.ts';
import { beginOffseason, finishAuction, lineupFor, nextUserFixture, setLineup, setSubs, simulate, subsFor } from '../shared/dynasty/league.ts';
import { autoSubs, isAvailable, lineupProblems } from '../shared/dynasty/lineup.ts';
import { simulateMatch, type Side } from '../shared/dynasty/match.ts';
import { squadOf } from '../shared/dynasty/owners.ts';
import { MIGRATIONS, openSave } from '../shared/dynasty/save.ts';
import type { League } from '../shared/dynasty/types.ts';
import { newLeague, playSeason, runAuction } from './dynasty-helpers.ts';

const season27 = (seed = 'alpha') => { const l = newLeague(seed); return finishAuction(l, runAuction(l)); };

describe('Impact Player rule', () => {
  const l = season27();
  const side = (t: string, subs = true): Side => {
    const xi = lineupFor(l, t, null).ids;
    return { teamId: t, xi: xi.map((id) => l.players[id]!), subs: subs ? autoSubs(squadOf(l, t), xi, l.rules, null).map((id) => l.players[id]!) : [] };
  };
  const pairs = Array.from({ length: 200 }, (_, i) => [TEAM_IDS[i % 10]!, TEAM_IDS[(i + 1 + (i % 8)) % 10]!] as const);
  const games = pairs.map(([h, a], i) => ({ h, a, m: simulateMatch({ seed: `imp${i}`, home: side(h), away: side(a), venue: h, neutral: false, rules: l.rules }) }));

  it('names up to five substitutes from the bench, never someone in the XI', () => {
    for (const t of TEAM_IDS) {
      const xi = lineupFor(l, t, null).ids, subs = autoSubs(squadOf(l, t), xi, l.rules, null);
      expect(subs.length).toBeGreaterThan(0);
      expect(subs.length).toBeLessThanOrEqual(5);
      expect(subs.some((id) => xi.includes(id))).toBe(false);
      expect(new Set(subs).size).toBe(subs.length);
    }
  });

  it('makes at most one lawful swap a side, at the innings break, and the sub really plays', () => {
    let swaps = 0;
    for (const { h, a, m } of games) {
      for (const t of [h, a]) {
        const mine = (m.impact ?? []).filter((x) => x.teamId === t);
        expect(mine.length).toBeLessThanOrEqual(1);
        const s = side(t);
        for (const x of mine) {
          swaps++;
          expect(s.subs!.map((p) => p.id)).toContain(x.in);
          expect(s.xi.map((p) => p.id)).toContain(x.out);
          // At most four overseas players on the field after the swap.
          const field = [...s.xi.filter((p) => p.id !== x.out), l.players[x.in]!];
          expect(field.filter((p) => p.overseas).length).toBeLessThanOrEqual(l.rules.lineup.maxOverseas);
          // The player who went off takes no part in the second innings, the one who came on takes none in the first.
          const [first, second] = m.innings;
          const inSecond = [...second.bat.map((b) => b.id), ...second.bowl.map((b) => b.id)];
          const inFirst = [...first.bat.map((b) => b.id), ...first.bowl.map((b) => b.id)];
          expect(inSecond).not.toContain(x.out);
          expect(inFirst).not.toContain(x.in);
        }
      }
      for (const i of m.innings) expect(i.bat.length).toBeLessThanOrEqual(11);
    }
    // Nearly every side uses it, as in the real league.
    expect(swaps / (games.length * 2)).toBeGreaterThan(0.6);
  });

  it('helps the side that uses it, and stays seeded', () => {
    let wins = 0;
    pairs.forEach(([h, a], i) => {
      // Same seed, same sides, only the away side has substitutes.
      const m = simulateMatch({ seed: `edge${i}`, home: side(h, false), away: side(a), venue: h, neutral: true, rules: l.rules });
      if (m.winner === a) wins++;
    });
    expect(wins / pairs.length).toBeGreaterThan(0.5);
    const again = simulateMatch({ seed: 'imp0', home: side(pairs[0]![0]), away: side(pairs[0]![1]), venue: pairs[0]![0], neutral: false, rules: l.rules });
    expect(again).toEqual(games[0]!.m);
  });

  it('lets the user name substitutes and refuses bad lists', () => {
    const date = nextUserFixture(l)!.date;
    const xi = lineupFor(l, 'CSK', date).ids;
    const bench = squadOf(l, 'CSK').filter((p) => !xi.includes(p.id)).map((p) => p.id);
    expect(() => setSubs(l, [xi[0]!])).toThrow(/already in the XI/);
    expect(() => setSubs(l, bench.slice(0, 6))).toThrow(/up to 5/);
    const n = setSubs(l, bench.slice(0, 2));
    expect(subsFor(n, 'CSK', xi, date)).toEqual(bench.slice(0, 2).filter((id) => isAvailable(n.players[id]!, date)));
    // Picking a substitute in the XI takes him off the list.
    const swapped = xi.map((id, k) => (k === 0 ? bench[0]! : id));
    if (!lineupProblems(swapped, squadOf(n, 'CSK'), n.rules, date).length) expect(setLineup(n, swapped).teams.CSK!.subs).toEqual([bench[1]]);
  });
});

describe('injuries', () => {
  const l = playSeason(season27('beta'));
  const hurt = l.fixtures.flatMap((f) => (f.result!.injuries ?? []).map((x) => ({ ...x, f })));

  it('happen at a believable rate, mostly short, some long', () => {
    expect(hurt.length).toBeGreaterThan(8);
    expect(hurt.length).toBeLessThan(60);
    const long = hurt.filter((x) => x.kind === 'long');
    expect(long.length).toBeGreaterThan(0);
    expect(long.length).toBeLessThan(hurt.length / 2);
    for (const x of hurt) {
      const [lo, hi] = l.rules.injuries[x.kind];
      expect(x.matches).toBeGreaterThanOrEqual(lo);
      expect(x.matches).toBeLessThanOrEqual(hi);
    }
  });

  it('keep the player out of his team\'s next matches', () => {
    let through = 0;
    for (const x of hurt) {
      const after = l.fixtures.filter((f) => f.date > x.f.date && (f.home === x.teamId || f.away === x.teamId)).slice(0, x.matches);
      // Only a squad with no other lawful XI lets an injured player play through.
      through += after.filter((f) => f.result!.innings.some((i) => i.bat.some((b) => b.id === x.id) || i.bowl.some((b) => b.id === x.id))).length;
    }
    expect(through).toBeLessThanOrEqual(1);
  });

  it('are the same on a replay and all heal over the offseason', () => {
    const again = playSeason(season27('beta'));
    expect(again.fixtures.map((f) => f.result!.injuries)).toEqual(l.fixtures.map((f) => f.result!.injuries));
    const next = beginOffseason(l);
    expect(Object.values(next.players).filter((p) => p.injury)).toEqual([]);
  });

  it('repair the user\'s own XI when one of his picks is hurt', () => {
    let checked = 0;
    for (const seed of ['gamma', 'delta', 'epsilon', 'zeta', 'eta', 'theta']) {
      if (checked) break;
      // Lock in the auto side as the user's own and play on until one of them is hurt.
      let n = season27(seed);
      n = setLineup(n, lineupFor(n, n.userTeam, nextUserFixture(n)!.date).ids);
      while (n.phase === 'season') for (const x of simulate(n, 'playoffs')) {
        const last = x.fixtures.filter((f) => f.result).at(-1)!;
        if ((last.result!.injuries ?? []).some((i) => i.teamId === x.userTeam) && nextUserFixture(x)) {
          checked++;
          expect(lineupFor(x, x.userTeam, nextUserFixture(x)!.date).problems).toEqual([]);
        }
        n = x;
      }
      // Every league match was played without the user having to step in.
      expect(n.fixtures.filter((f) => f.stage === 'league').every((f) => f.result)).toBe(true);
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe('saves', () => {
  it('upgrade a version 4 save with nobody hurt and substitutes picked automatically', () => {
    const l = season27();
    const old = structuredClone(l) as unknown as Record<string, unknown> & { players: Record<string, Record<string, unknown>>; teams: Record<string, Record<string, unknown>>; rules: Record<string, Record<string, unknown>> };
    old.schema = 4;
    for (const p of Object.values(old.players)) delete p.injury;
    for (const t of Object.values(old.teams)) delete t.subs;
    delete old.rules.injuries; delete old.rules.lineup!.subs;
    const r = openSave(old, MIGRATIONS);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const up = r.league as League;
    expect(Object.values(up.players).every((p) => p.injury === null)).toBe(true);
    expect(Object.values(up.teams).every((t) => t.subs === null)).toBe(true);
    expect(up.rules.lineup.subs).toBe(5);
  });
});
