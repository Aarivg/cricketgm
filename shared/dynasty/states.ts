import data from '../../data/domestic-results.json' with { type: 'json' };
import { roll } from '../rng.ts';
import { representativeMatch } from './representative.ts';
export function states(seed: string, year: number) {
  const teams: { state: string; squad: typeof registered; wins: number; diff: number; games: number }[] = [];
  const registered = data.map((p) => ({
    id: 'sma-' + p.id,
    name: p.name,
    state: p.state === 'Keralam' ? 'Kerala' : p.state,
    bat: Math.min(90, 35 + (1.6 * (p.runs + 120)) / (p.games + 6)),
    bowl: Math.min(90, 24 + (35 * (p.wickets + 4)) / (p.games + 6)),
    points: 0,
    runs: 0,
    wickets: 0,
  }));
  const residual: typeof registered = [];
  function enter(state: string, squad: typeof registered) {
    teams.push({ state, squad, wins: 0, diff: 0, games: 0 });
  }
  const priority = (p: (typeof registered)[number]) => Math.max(p.bat, p.bowl) + roll(seed + year + p.id) * 14;
  for (const state of new Set(registered.map((p) => p.state))) {
    const pool = registered.filter((p) => p.state === state).sort((a, b) => priority(b) - priority(a));
    if (pool.length >= 11) enter(state, pool.splice(0, 11));
    residual.push(...pool);
  }
  // Players from thin registers remain eligible via combined select sides, never a false state affiliation.
  residual.sort((p, q) => q.bowl - p.bowl);
  const count = Math.floor(residual.length / 11);
  for (let i = 0; i < count; i++)
    enter('Select XI ' + (i + 1), residual.filter((_, k) => k % count === i).slice(0, 11));
  const fixtures = [];
  for (const [i, a] of teams.entries())
    for (const b of teams.slice(i + 1)) {
      const {
        first: x,
        second: y,
        homeWin,
        card,
      } = representativeMatch(seed + year + a.state + b.state, a.squad, b.squad);
      for (const side of [a, b]) {
        side.games++;
        for (const p of side.squad) {
          const q = card.get(p.id)!;
          p.points += q.runs + 20 * q.wickets;
          p.runs += q.runs;
          p.wickets += q.wickets;
        }
      }
      const winner = homeWin ? a : b;
      winner.wins++;
      a.diff += x - y;
      b.diff += y - x;
      fixtures.push([a.state, b.state, x, y, winner.state]);
    }
  return { teams: teams.sort((a, b) => b.wins - a.wins || b.diff - a.diff), fixtures };
}
