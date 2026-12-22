import data from '../../data/domestic-results.json' with { type: 'json' };
import { roll } from '../rng.ts';
export function states(seed: string, year: number) {
  const teams = [...new Set(data.map((p) => p.state))].map((state) => {
    const squad = data
      .filter((p) => p.state === state)
      .map((p) => ({
        id: 'sma-' + p.id,
        name: p.name,
        skill: (p.runs + 20 * p.wickets + 120) / (p.games + 6) + roll(seed + year + p.id) * 10,
        points: 0,
      }))
      .sort((a, b) => b.skill - a.skill)
      .slice(0, 11);
    return { state, squad, wins: 0, diff: 0, games: 0 };
  });
  const fixtures = [];
  for (const [i, a] of teams.entries())
    for (const b of teams.slice(i + 1)) {
      const score = (t: typeof a) => {
        t.games++;
        const key = seed + year + a.state + b.state + t.state;
        for (const p of t.squad) p.points += Math.round(p.skill * 2 * roll(key + p.id));
        return Math.round(87 + roll(key) * 90 + t.squad.reduce((n, p) => n + p.skill, 0) / t.squad.length);
      };
      const x = score(a),
        y = score(b);
      const winner = x > y || (x === y && roll(seed + a.state + b.state + year) > 0.5) ? a : b;
      winner.wins++;
      a.diff += x - y;
      b.diff += y - x;
      fixtures.push([a.state, b.state, x, y, winner.state]);
    }
  return { teams: teams.sort((a, b) => b.wins - a.wins || b.diff - a.diff), fixtures };
}
