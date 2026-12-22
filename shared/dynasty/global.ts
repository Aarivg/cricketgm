import { tour, tours } from './tours.ts';
import { affiliateProgress } from './affiliate.ts';
import type { League } from './types.ts';
export function worldForm(l: League) {
  const totals = new Map<
    string,
    { name: string; events: Set<string>; games: number; score: number; weight: number }
  >();
  const ids = new Map(Object.values(l.players).map((p) => [p.name, p.id]));
  function add(id: string, name: string, t: string, g: number, points: number, age: number, factor: number) {
    if (!g) return;
    const key = ids.get(name) ?? id;
    const x = totals.get(key) ?? { name, events: new Set<string>(), games: 0, weight: 0, score: 0 };
    x.events.add(t);
    x.games += g;
    x.weight += g * 0.7 ** age;
    x.score += points * factor * 0.7 ** age;
    totals.set(key, x);
  }
  for (let age = 0; age < 3; age++) {
    const year = l.season - age;
    if (age && !l.history.some((h) => h.season === year)) continue;
    const history = l.history.find((h) => h.season === year);
    for (const p of Object.values(l.players)) {
      const s = p.seasons.find((s) => s.season === year);
      if (!s) continue;
      const opponents =
        history?.games
          ?.filter(([a, b]) => a === s.teamId || b === s.teamId)
          .map(([a, b]) => history.table.find((r) => r.teamId === (a === s.teamId ? b : a))!)
          .filter(Boolean) ?? [];
      const strength = opponents.length
        ? opponents.reduce((n, r) => n + r.wins / Math.max(1, r.played), 0) / opponents.length
        : 0.5;
      add(p.id, p.name, 'IPL', s.m, s.runs + 20 * s.wkts, age, 0.9 + 0.2 * strength);
    }
    if (year < 2027) continue;
    tours.forEach((t, i) => {
      const x = tour(i, l.seed, year, age ? 1 : affiliateProgress(l), l.affiliate);
      const depth = x.roster.filter((p) => ids.has(p.name)).length / x.roster.length;
      const records = new Map(x.table.map((r) => [r.club, r.wins / Math.max(1, r.played)]));
      for (const g of x.games)
        for (const p of g.card ?? []) {
          const opponent = g.a === p.club ? g.b : g.a;
          add(
            p.id,
            p.name,
            t,
            1,
            p.runs + 20 * p.wickets,
            age,
            (0.72 + Math.min(0.25, depth)) * (0.9 + 0.2 * (records.get(opponent) ?? 0.5)),
          );
        }
    });
  }
  return [...totals.values()]
    .map((x) => ({
      name: x.name,
      events: [...x.events].join(', '),
      games: x.games,
      score: +(x.score / (x.weight + 4)).toFixed(2),
    }))
    .sort((a, b) => b.score - a.score);
}
