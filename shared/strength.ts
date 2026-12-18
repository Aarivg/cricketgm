/**
 * Team overall: the average rating of the best lawful XI, with batting, bowling and depth sub-scores.
 * Used on the auction screen (live after every sale), the dynasty table, team pages and the season recap.
 *
 * A lawful XI has 11 players, at most four overseas, a wicketkeeper and at least five bowling options. A squad that cannot
 * field one yet (early in a mega auction, say) is filled with replacement-level domestic players, so its overall rises as it
 * buys, and it is marked incomplete.
 */
import type { Role, TeamId } from './types.ts';

export interface StrengthPlayer { id: string; role: Role; overseas: boolean; rating: number; bat?: number; bowl?: number }
export interface TeamStrength {
  /** Average rating of the best lawful XI. */
  overall: number;
  /** Average batting skill of the XI's top seven batters. */
  batting: number;
  /** Average bowling skill of the XI's top five bowlers. */
  bowling: number;
  /** Average rating of the best five players outside the XI. */
  depth: number;
  xi: string[];
  /** False when replacement players had to fill the XI. */
  complete: boolean;
}
export interface XiRules { size: number; maxOverseas: number; minKeepers: number; minBowlingOptions: number }
export const XI_RULES: XiRules = { size: 11, maxOverseas: 4, minKeepers: 1, minBowlingOptions: 5 };

/** A domestic player any team could sign for nothing. */
export const REPLACEMENT = 55;
const BENCH = 5;

const isBowling = (r: Role) => r === 'AR' || r === 'PACE' || r === 'SPIN';
/** Batting and bowling skill, from the player's own numbers when known, otherwise from role and rating. */
export function skills(p: StrengthPlayer): { bat: number; bowl: number } {
  if (p.bat !== undefined && p.bowl !== undefined) return { bat: p.bat, bowl: p.bowl };
  if (p.role === 'BAT' || p.role === 'WK') return { bat: p.rating, bowl: 0 };
  if (p.role === 'AR') return { bat: p.rating - 3, bowl: p.rating - 3 };
  return { bat: Math.round(p.rating * 0.35), bowl: p.rating };
}

const filler = (role: Role, i: number): StrengthPlayer => ({
  id: `replacement-${role}-${i}`, role, overseas: false, rating: REPLACEMENT,
  bat: role === 'PACE' ? 18 : REPLACEMENT, bowl: role === 'PACE' ? REPLACEMENT : 0,
});
const FILLERS: StrengthPlayer[] = [filler('WK', 0), ...Array.from({ length: 6 }, (_, i) => filler('BAT', i)), ...Array.from({ length: 6 }, (_, i) => filler('PACE', i))];

/** The best lawful XI by total rating, found exactly over role and overseas counts. */
function bestXi(pool: StrengthPlayer[], r: XiRules): StrengthPlayer[] {
  const rank = (a: StrengthPlayer, b: StrengthPlayer) => b.rating - a.rating || (a.id < b.id ? -1 : 1);
  type Cell = { v: number; picks: StrengthPlayer[] };
  // State: picked, overseas, keepers (0 or 1 is enough), bowling options (capped at the minimum).
  const key = (n: number, o: number, k: number, b: number) => n + 16 * (o + 16 * (k + 2 * b));
  let table = new Map<number, Cell>([[0, { v: 0, picks: [] }]]);
  for (const role of ['WK', 'BAT', 'AR', 'PACE', 'SPIN'] as Role[]) {
    const home = pool.filter((p) => p.role === role && !p.overseas).sort(rank), away = pool.filter((p) => p.role === role && p.overseas).sort(rank);
    const next = new Map<number, Cell>();
    for (const [k0, cell] of table) {
      const n = k0 % 16, o = Math.trunc(k0 / 16) % 16, k = Math.trunc(k0 / 256) % 2, b = Math.trunc(k0 / 512);
      for (let a = 0; a <= Math.min(away.length, r.maxOverseas - o, r.size - n); a++) {
        for (let h = 0; h <= Math.min(home.length, r.size - n - a); h++) {
          const picks = [...away.slice(0, a), ...home.slice(0, h)];
          const c = a + h;
          const at = key(n + c, o + a, Math.min(1, k + (role === 'WK' ? c : 0)), Math.min(r.minBowlingOptions, b + (isBowling(role) ? c : 0)));
          const v = cell.v + picks.reduce((t, p) => t + p.rating, 0);
          const old = next.get(at);
          if (!old || v > old.v + 1e-9) next.set(at, { v, picks: [...cell.picks, ...picks] });
        }
      }
    }
    table = next;
  }
  // Replacement players guarantee a lawful side; take the best over every overseas count.
  let best: Cell | null = null;
  for (let o = 0; o <= r.maxOverseas; o++) { const c = table.get(key(r.size, o, 1, r.minBowlingOptions)); if (c && (!best || c.v > best.v + 1e-9)) best = c; }
  return best!.picks;
}

const avg = (xs: number[], n: number, fill: number) => { const top = [...xs].sort((a, b) => b - a).slice(0, n); while (top.length < n) top.push(fill); return top.reduce((t, x) => t + x, 0) / n; };
const one = (x: number) => Math.round(x * 10) / 10;

export function teamStrength(squad: readonly StrengthPlayer[], r: XiRules = XI_RULES): TeamStrength {
  const xi = bestXi([...squad, ...FILLERS], r);
  const ids = new Set(xi.map((p) => p.id));
  const sk = xi.map(skills);
  const bench = squad.filter((p) => !ids.has(p.id)).map((p) => p.rating);
  return {
    overall: one(xi.reduce((t, p) => t + p.rating, 0) / r.size),
    batting: one(avg(sk.map((s) => s.bat), 7, REPLACEMENT)),
    bowling: one(avg(xi.filter((p) => isBowling(p.role)).map((p) => skills(p).bowl), 5, REPLACEMENT)),
    depth: one(avg(bench, BENCH, REPLACEMENT - 5)),
    xi: xi.filter((p) => !p.id.startsWith('replacement-')).map((p) => p.id),
    complete: xi.every((p) => !p.id.startsWith('replacement-')),
  };
}

/** Rank by overall, then batting plus bowling, then team code. 1 is best. */
export function strengthRanks(all: Record<TeamId, TeamStrength>): Record<TeamId, number> {
  const order = Object.keys(all).sort((a, b) => all[b]!.overall - all[a]!.overall || all[b]!.batting + all[b]!.bowling - all[a]!.batting - all[a]!.bowling || (a < b ? -1 : 1));
  return Object.fromEntries(order.map((id, i) => [id, i + 1]));
}
