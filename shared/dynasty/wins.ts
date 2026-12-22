import type { LiveBall } from './match.ts';
import type { ClubStats } from './types.ts';
export function wins(lines: ClubStats[]) {
  let wpa = 0,
    first = 0,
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
      first += s.firstWpa ?? 0;
      tracked = true;
      wpa += s.wpa;
      clutch += s.clutchWpa ?? 0;
    }
    bat += (s.runs - 1.25 * s.balls + 9 * (s.balls / 17 - s.outs)) / 65;
    bowl += (1.55 * s.bowlBalls - s.conceded + 9 * (s.wkts - s.bowlBalls / 24)) / 65;
    if (s.catches !== undefined) field += (2 * (s.catches - 0.3 * s.m)) / 65;
    pay += s.salary ?? 0;
  }
  return { tracked, first, wpa, clutch, games, bat, bowl, field, total: bat + bowl + field, pay };
}

/** Neutral-strength projection for the first batting side, sampled after each over. */
export function odds(b: LiveBall, limit = 120) {
  limit=b.allocation??limit;
  const left = Math.max(0, limit - b.balls);
  const par = (n: number, w: number) =>
    n * (1.48 + 0.14 * (1 - n / limit)) * Math.min(1, ((10 - w) * 17) / Math.max(n, 1)) ** 0.58;
  if (b.innings === 1) {
    const projected = b.runs + par(left, b.wkts);
    return 1 / (1 + Math.exp((par(limit, 0) - projected) / (1.25 * Math.sqrt(limit + left))));
  }
  const need = (b.target ?? 0) - b.runs;
  if (need <= 0) return 0;
  if (!left || b.wkts >= 10) return need === 1 ? 0.5 : 1;
  return 1 / (1 + Math.exp((par(left, b.wkts) - need + 0.5) / (1.25 * Math.sqrt(left))));
}
export function curve(feed: LiveBall[], limit: number) {
  const points = [50];
  for (const [i, b] of feed.entries()) {
    if (b.innings > 2) break;
    if ((!b.wide && b.balls % 6 === 0) || feed[i + 1]?.innings !== b.innings)
      points.push(Math.round(100 * odds(b, limit)));
  }
  return points;
}
export function chaseImpact(feed: LiveBall[], limit = 120) {
  const totals = new Map<string, { wpa: number; first: number; clutch: number }>();
  let previous = 0.5;
  for (const b of feed) {
    if (b.innings > 2 || !b.bowler || !b.batter) continue;
    const prob = odds(b, limit);
    const prior = b.innings === 1 ? previous : 1 - previous,
      now = b.innings === 1 ? prob : 1 - prob;
    const credit = (id: string, delta: number) => {
      const row = totals.get(id) ?? { wpa: 0, first: 0, clutch: 0 };
      if (b.innings === 1) row.first += delta;
      else row.wpa += delta;
      if (b.innings === 2 && b.balls > (b.allocation ?? limit) - 30 && prior! >= 0.2 && prior! <= 0.8)
        row.clutch += delta;
      totals.set(id, row);
    };
    if (!b.wide) credit(b.batter.id, now - prior);
    credit(b.bowler.id, prior - now);
    previous = prob;
  }
  return totals;
}
