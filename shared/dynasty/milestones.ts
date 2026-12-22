import type { League } from './types.ts';
import { clubLines } from './clubStats.ts';
export function milestones(l: League) {
  let titles = 0,
    wins = 0,
    profit = 0,
    playoffs = 0;
  const badges = new Map<string, number>(),
    champions: { age: number; name: string; season: number }[] = [];
  for (const h of l.history) {
    const team = h.user.team ?? l.userTeam,
      won = team === h.champion;
    titles += Number(won);
    wins += h.table.find((t) => t.teamId === team)?.wins ?? 0;
    profit += Math.max(0, h.board?.profit ?? 0);
    playoffs += Number(h.playoffs.some((f) => [f.home, f.away].includes(team)));
    for (const [key, amount, steps] of [
      ['Titles', titles, [2, 3, 5]],
      ['Wins', wins, [25, 50, 100]],
      ['Profit (lakh)', profit, [1000, 5000, 10000]],
      ['Playoff trips', playoffs, [3, 5, 10]],
    ] as const)
      for (const n of steps) if (amount >= n && !badges.has(key + n)) badges.set(key + n, h.season);
    for (const p of Object.values(l.players))
      if (p.seasons.flatMap(clubLines).some((s) => s.season === h.season && s.teamId === h.champion && s.m > 0))
        champions.push({ name: p.name, age: p.age - ((p.retired ?? l.season) - h.season), season: h.season });
  }
  const rows: [string, number | undefined][] = [];
  for (const [label, goals] of [
    ['Titles', [2, 3, 5]],
    ['Wins', [25, 50, 100]],
    ['Profit (lakh)', [1000, 5000, 10000]],
    ['Playoff trips', [3, 5, 10]],
  ] as const)
    for (const n of goals) rows.push([label + ' · ' + n, badges.get(label + n)]);
  return { rows, youngest: champions.sort((a, b) => a.age - b.age || a.season - b.season).slice(0, 10) };
}
