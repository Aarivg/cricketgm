import type { LiveBall } from './match.ts';
import type { ClubStats } from './types.ts';
export function wins(lines: ClubStats[]) {
  let wpa = 0,
    clutch = 0,
    tracked = false,
    games = 0,
    bat = 0,
    bowl = 0,
    field = 0,
    pay = 0;
  for (const s of lines) {
    games += s.m;
    if (s.wpa !== undefined) {
      tracked = true;
      wpa += s.wpa;
      clutch += s.clutchWpa ?? 0;
    }
    bat += (s.runs - 1.25 * s.balls + 9 * (s.balls / 17 - s.outs)) / 65;
    bowl += (1.55 * s.bowlBalls - s.conceded + 9 * (s.wkts - s.bowlBalls / 24)) / 65;
    if (s.catches !== undefined) field += (2 * (s.catches - 0.3 * s.m)) / 65;
    pay += s.salary ?? 0;
  }
  return { tracked, wpa, clutch, games, bat, bowl, field, total: bat + bowl + field, pay };
}

/** Approximate chase chances from balls, wickets and target. No super overs. */
export function chaseImpact(feed: LiveBall[]) {
  const totals = new Map<string, { wpa: number; clutch: number }>();
  const chance = (balls: number, wkts: number, need: number) => {
    if (need <= 0) return 1;
    if (balls <= 0 || wkts >= 10) return need === 1 ? 0.5 : 0;
    const par = balls * (1.48 + 0.14 * (1 - balls / 120)) * Math.min(1, ((10 - wkts) * 17) / balls) ** 0.58;
    return 1 / (1 + Math.exp((need - 0.5 - par) / (1.25 * Math.sqrt(balls))));
  };
  let prior: number | undefined;
  for (const b of feed) {
    if (b.innings !== 2 || !b.target || !b.bowler || !b.batter) continue;
    prior ??= chance(120, 0, b.target);
    const now = chance(120 - b.balls, b.wkts, b.target - b.runs);
    const credit = (id: string, delta: number) => {
      const row = totals.get(id) ?? { wpa: 0, clutch: 0 };
      row.wpa += delta;
      if (b.balls > 90 && prior! >= 0.2 && prior! <= 0.8) row.clutch += delta;
      totals.set(id, row);
    };
    if (!b.wide) credit(b.batter.id, now - prior);
    credit(b.bowler.id, prior - now);
    prior = now;
  }
  return totals;
}
