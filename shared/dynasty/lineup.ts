import type { Role } from '../types.ts';
import { ROLES } from '../types.ts';
import type { DynastyRules } from './rules.ts';
import { isBowler } from './rules.ts';
import type { DPlayer } from './types.ts';

/** One number for how good a player is at their job. Drives auctions and lineups; matches use bat and bowl directly. */
export function overall(p: Pick<DPlayer, 'role' | 'bat' | 'bowl'>): number {
  if (p.role === 'BAT' || p.role === 'WK') return Math.round(p.bat);
  if (p.role === 'AR') return Math.round(Math.min(95, Math.max(p.bat, p.bowl) * 0.62 + Math.min(p.bat, p.bowl) * 0.38 + 4));
  return Math.round(p.bowl);
}
/** Overall plus current form, as selectors see it. */
export const selectionValue = (p: DPlayer, r: DynastyRules) => overall(p) + p.form * r.match.formWeight + (isBowler(p.role) && p.role !== 'AR' ? p.bat * 0.03 : 0);

/** Free to play on this date: not joining late, and not injured. Without a date, nothing is checked. */
export const isAvailable = (p: DPlayer, date: string | null) => !p.onLoan && (!date || ((!p.availableAfter || date > p.availableAfter) && !p.injury));
/** Why a player cannot play on this date, or null. */
export function unavailableWhy(p: DPlayer, date: string | null): string | null {
  if(p.onLoan)return 'on an affiliate loan';
  if (!date) return null;
  if (p.injury) return `injured (${p.injury.what}) for ${p.injury.left} more ${p.injury.left === 1 ? 'match' : 'matches'}`;
  if (p.availableAfter && date <= p.availableAfter) return `not available until after ${p.availableAfter}`;
  return null;
}

/** Everything wrong with an XI, in plain words. Empty means it can play. */
export function lineupProblems(ids: readonly string[], squad: readonly DPlayer[], r: DynastyRules, date: string | null): string[] {
  const by = new Map(squad.map((p) => [p.id, p]));
  const out: string[] = [];
  const xi = ids.map((id) => by.get(id)).filter((p): p is DPlayer => !!p);
  if (ids.length !== r.lineup.size) out.push(`Pick ${r.lineup.size} players. You have ${ids.length}.`);
  if (new Set(ids).size !== ids.length) out.push('The same player is picked twice.');
  if (xi.length !== ids.length) out.push('Someone in this XI is no longer in the squad.');
  const os = xi.filter((p) => p.overseas).length;
  if (os > r.lineup.maxOverseas) out.push(`${os} overseas players. The limit is ${r.lineup.maxOverseas}.`);
  if (xi.filter((p) => p.role === 'WK').length < r.lineup.minKeepers) out.push('You need a wicketkeeper.');
  const bowl = xi.filter((p) => isBowler(p.role)).length;
  if (bowl < r.lineup.minBowlingOptions) out.push(`${bowl} bowling options. You need ${r.lineup.minBowlingOptions}.`);
  for (const p of xi) { const why = unavailableWhy(p, date); if (why) out.push(`${p.name} is ${why}.`); }
  return out;
}

const SHAPES: Record<'balanced' | 'any', Record<Role, [number, number]>> = {
  balanced: { BAT: [2, 6], WK: [1, 3], AR: [0, 5], PACE: [1, 5], SPIN: [0, 3] },
  any: { BAT: [0, 5], WK: [1, 6], AR: [0, 10], PACE: [0, 10], SPIN: [0, 10] },
};

/**
 * The strongest lawful XI, found exactly: best picks per role for each overseas count, combined across roles.
 * Returns ids in batting order, or null when the squad cannot field a lawful side.
 */
export function autoPick(squad: readonly DPlayer[], r: DynastyRules, date: string | null): string[] | null {
  const pool = squad.filter((p) => isAvailable(p, date));
  for (const shape of ['balanced', 'any'] as const) {
    const xi = solve(pool, r, SHAPES[shape], shape === 'balanced');
    if (xi) return battingOrder(xi);
  }
  return null;
}

function solve(pool: DPlayer[], r: DynastyRules, shape: Record<Role, [number, number]>, balanced: boolean): DPlayer[] | null {
  const value = new Map(pool.map((p) => [p.id, selectionValue(p, r)]));
  const rank = (a: DPlayer, b: DPlayer) => value.get(b.id)! - value.get(a.id)! || (a.id < b.id ? -1 : 1);
  // Cells keyed by picked, overseas, bowling options, specialist bowlers and batters.
  type Cell = { v: number; picks: DPlayer[] };
  let table = new Map<number, Cell>([[0, { v: 0, picks: [] }]]);
  const key = (n: number, o: number, b: number, s: number) => n + 12 * (o + 12 * (b + 12 * s));
  for (const role of ROLES) {
    const home = pool.filter((p) => p.role === role && !p.overseas).sort(rank);
    const away = pool.filter((p) => p.role === role && p.overseas).sort(rank);
    const [lo, hi] = shape[role];
    const next = new Map<number, Cell>();
    for (const [k, cell] of table) {
      const n = k % 12, o = Math.trunc(k / 12) % 12, b = Math.trunc(k / 144) % 12, s = Math.trunc(k / 1728);
      for (let a = 0; a <= Math.min(away.length, r.lineup.maxOverseas - o, hi); a++) {
        for (let h = Math.max(0, lo - a); h <= Math.min(home.length, hi - a, r.lineup.size - n - a); h++) {
          const picks = [...away.slice(0, a), ...home.slice(0, h)];
          const c = a + h;
          const v = cell.v + picks.reduce((t, p) => t + value.get(p.id)!, 0);
          const at = key(n + c, o + a, b + (isBowler(role) ? c : 0), s + (role === 'PACE' || role === 'SPIN' ? c : 0));
          const old = next.get(at);
          if (!old || v > old.v + 1e-9) next.set(at, { v, picks: [...cell.picks, ...picks] });
        }
      }
    }
    table = next;
  }
  let best: Cell | null = null;
  for (const [k, cell] of table) {
    const n = k % 12, b = Math.trunc(k / 144) % 12, s = Math.trunc(k / 1728);
    if (n !== r.lineup.size || b < r.lineup.minBowlingOptions) continue;
    if (balanced && (s < 3 || s > 5 || b > 7)) continue;
    if (!best || cell.v > best.v + 1e-9) best = cell;
  }
  return best?.picks ?? null;
}

/** Everything wrong with a list of Impact Player substitutes. Unavailable ones are allowed: they are simply skipped. */
export function subsProblems(ids: readonly string[], xi: readonly string[], squad: readonly DPlayer[], r: DynastyRules): string[] {
  const out: string[] = [], by = new Set(squad.map((p) => p.id));
  if (ids.length > r.lineup.subs) out.push(`Name up to ${r.lineup.subs} substitutes. You have ${ids.length}.`);
  if (new Set(ids).size !== ids.length) out.push('The same substitute is named twice.');
  if (ids.some((id) => xi.includes(id))) out.push('A substitute is already in the XI.');
  if (ids.some((id) => !by.has(id))) out.push('A substitute is no longer in the squad.');
  return out;
}

/**
 * Five substitutes for an XI: the best bowlers and batters left on the bench, so the side can strengthen whichever half of
 * the game comes second. Domestic players come first when the XI already has its four overseas.
 */
export function autoSubs(squad: readonly DPlayer[], xi: readonly string[], r: DynastyRules, date: string | null): string[] {
  const inXi = new Set(xi), osFull = squad.filter((p) => inXi.has(p.id) && p.overseas).length >= r.lineup.maxOverseas;
  const bench = squad.filter((p) => !inXi.has(p.id) && isAvailable(p, date));
  const score = (p: DPlayer, x: number) => x + p.form * r.match.formWeight - (osFull && p.overseas ? 50 : 0);
  const byId = (a: DPlayer, b: DPlayer) => (a.id < b.id ? -1 : 1);
  const bowlers = bench.filter((p) => isBowler(p.role)).sort((a, b) => score(b, b.bowl) - score(a, a.bowl) || byId(a, b));
  const batters = bench.filter((p) => p.role !== 'PACE' && p.role !== 'SPIN').sort((a, b) => score(b, b.bat) - score(a, a.bat) || byId(a, b));
  const out: string[] = [];
  const take = (list: DPlayer[], n: number) => { for (const p of list) { if (n <= 0 || out.length >= r.lineup.subs) break; if (!out.includes(p.id)) { out.push(p.id); n--; } } };
  take(bowlers, 3); take(batters, 2); take([...bowlers, ...batters], r.lineup.subs);
  return out;
}

/** Best batters first. Good enough for a default; the user can reorder. */
export const battingOrder = (xi: DPlayer[]): string[] =>
  [...xi].sort((a, b) => b.bat - a.bat || (a.id < b.id ? -1 : 1)).map((p) => p.id);
