import type { ClubStats } from './types.ts';
export function wins(lines: ClubStats[]) {
  let games = 0,
    bat = 0,
    bowl = 0,
    field = 0,
    pay = 0;
  for (const s of lines) {
    games += s.m;
    bat += (s.runs - 1.25 * s.balls + 9 * (s.balls / 17 - s.outs)) / 65;
    bowl += (1.55 * s.bowlBalls - s.conceded + 9 * (s.wkts - s.bowlBalls / 24)) / 65;
    if (s.catches !== undefined) field += (2 * (s.catches - 0.3 * s.m)) / 65;
    pay += s.salary ?? 0;
  }
  return { games, bat, bowl, field, total: bat + bowl + field, pay };
}
