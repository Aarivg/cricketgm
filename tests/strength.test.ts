import { describe, expect, it } from 'vitest';
import { finishAuction } from '../shared/dynasty/league.ts';
import { lineupProblems, overall } from '../shared/dynasty/lineup.ts';
import { squadOf } from '../shared/dynasty/owners.ts';
import { leagueStrengths, strengthInput } from '../shared/dynasty/strength.ts';
import { hash, mulberry32 } from '../shared/rng.ts';
import { REPLACEMENT, XI_RULES, skills, strengthRanks, teamStrength, type StrengthPlayer } from '../shared/strength.ts';
import { ROLES, type Role } from '../shared/types.ts';
import { newLeague, openAuction, runAuction } from './dynasty-helpers.ts';

const lawful = (xi: StrengthPlayer[]) => xi.length === 11 && xi.filter((p) => p.overseas).length <= 4 && xi.some((p) => p.role === 'WK') && xi.filter((p) => p.role !== 'BAT' && p.role !== 'WK').length >= 5;
/** Every 11 from the squad, the best lawful total. Only for small squads. */
function brute(squad: StrengthPlayer[]): number {
  let best = -1;
  const pick: StrengthPlayer[] = [];
  const go = (i: number) => {
    if (pick.length === 11) { if (lawful(pick)) best = Math.max(best, pick.reduce((t, p) => t + p.rating, 0)); return; }
    if (i >= squad.length || squad.length - i < 11 - pick.length) return;
    pick.push(squad[i]!); go(i + 1); pick.pop(); go(i + 1);
  };
  go(0);
  return best;
}
function randomSquad(seed: string, n: number): StrengthPlayer[] {
  const r = mulberry32(hash(seed));
  return Array.from({ length: n }, (_, i) => ({ id: `p${i}`, role: ROLES[Math.floor(r() * 5)] as Role, overseas: r() < 0.35, rating: 55 + Math.floor(r() * 35) }));
}

describe('team overall', () => {
  it('is the average of the best lawful XI, found exactly', () => {
    for (let k = 0; k < 30; k++) {
      const squad = randomSquad(`s${k}`, 15);
      const want = brute(squad);
      if (want < 0) continue; // this squad needs replacement players; checked below
      const s = teamStrength(squad);
      expect(s.complete).toBe(true);
      expect(s.overall).toBeCloseTo(Math.round((want / 11) * 10) / 10, 5);
      expect(lawful(squad.filter((p) => s.xi.includes(p.id)))).toBe(true);
    }
  });

  it('fills gaps with replacement players and marks the XI incomplete', () => {
    const five: StrengthPlayer[] = [{ id: 'a', role: 'BAT', overseas: false, rating: 85 }, { id: 'b', role: 'PACE', overseas: false, rating: 84 }, { id: 'c', role: 'WK', overseas: true, rating: 82 }, { id: 'd', role: 'SPIN', overseas: false, rating: 80 }, { id: 'e', role: 'AR', overseas: true, rating: 79 }];
    const s = teamStrength(five);
    expect(s.complete).toBe(false);
    expect(s.xi.sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(s.overall).toBeCloseTo((85 + 84 + 82 + 80 + 79 + 6 * REPLACEMENT) / 11, 1);
    expect(s.depth).toBe(REPLACEMENT - 5);
    // Five overseas stars: only four can play.
    const os = Array.from({ length: 5 }, (_, i): StrengthPlayer => ({ id: `o${i}`, role: i ? 'PACE' : 'WK', overseas: true, rating: 90 }));
    expect(teamStrength(os).xi).toHaveLength(4);
  });

  it('never falls when a team adds a player, and sub-scores follow the XI', () => {
    for (let k = 0; k < 20; k++) {
      const squad = randomSquad(`m${k}`, 18);
      let last = teamStrength(squad.slice(0, 6)).overall;
      for (let n = 7; n <= squad.length; n++) {
        const s = teamStrength(squad.slice(0, n));
        expect(s.overall).toBeGreaterThanOrEqual(last - 1e-9);
        last = s.overall;
      }
      const s = teamStrength(squad);
      const inXi = squad.filter((p) => s.xi.includes(p.id));
      const top = (xs: number[], n: number) => xs.sort((a, b) => b - a).slice(0, n).reduce((t, x) => t + x, 0) / n;
      if (s.complete) {
        expect(s.batting).toBeCloseTo(Math.round(top(inXi.map((p) => skills(p).bat), 7) * 10) / 10, 5);
        expect(s.bowling).toBeCloseTo(Math.round(top(inXi.filter((p) => p.role !== 'BAT' && p.role !== 'WK').map((p) => skills(p).bowl), 5) * 10) / 10, 5);
      }
    }
  });

  it('ranks teams by overall', () => {
    const r = strengthRanks({ A: teamStrength(randomSquad('a', 20)), B: teamStrength(randomSquad('b', 20)), C: teamStrength(randomSquad('c', 20)) });
    expect(Object.values(r).sort()).toEqual([1, 2, 3]);
  });
});

describe('in a dynasty', () => {
  const l = newLeague('strength');

  it('agrees with the lineup rules: the overall XI is one the team could field', () => {
    const { strengths } = leagueStrengths(l);
    for (const id of Object.keys(l.teams)) {
      const s = strengths[id]!;
      if (!s.complete) continue;
      expect(lineupProblems(s.xi, squadOf(l, id), l.rules, null)).toEqual([]);
      expect(s.overall).toBeCloseTo(Math.round((s.xi.reduce((t, x) => t + overall(l.players[x]!), 0) / 11) * 10) / 10, 5);
    }
  });

  it('changes live after every sale: only the buyer moves, and never down', () => {
    const end = runAuction(l, [], openAuction(l));
    const done = finishAuction(l, end);
    const opening = leagueStrengths(l).strengths;
    // Replay the sales one at a time against the opening squads.
    const squads: Record<string, StrengthPlayer[]> = Object.fromEntries(Object.keys(l.teams).map((id) => [id, squadOf(l, id).map(strengthInput)]));
    let now = { ...opening };
    for (const h of end.history.filter((x) => x.status === 'sold')) {
      squads[h.teamId!]!.push(strengthInput(l.players[h.playerId]!));
      const next = { ...now, [h.teamId!]: teamStrength(squads[h.teamId!]!, l.rules.lineup) };
      expect(next[h.teamId!]!.overall).toBeGreaterThanOrEqual(now[h.teamId!]!.overall - 1e-9);
      now = next;
    }
    // The replay ends where the finished league does.
    const final = leagueStrengths(done).strengths;
    for (const id of Object.keys(l.teams)) expect(now[id]!.overall).toBeCloseTo(final[id]!.overall, 5);
  });

  it('gives every team a rank, so the user can see where he stands', () => {
    const { ranks } = leagueStrengths(l);
    expect(Object.values(ranks).sort((a, b) => a - b)).toEqual(Object.keys(l.teams).map((_, i) => i + 1));
    expect(ranks[l.userTeam]).toBeGreaterThanOrEqual(1);
  });

  it('uses the same rules as the XI picker', () => {
    expect(l.rules.lineup.maxOverseas).toBe(XI_RULES.maxOverseas);
    expect(l.rules.lineup.minBowlingOptions).toBe(XI_RULES.minBowlingOptions);
  });
});
