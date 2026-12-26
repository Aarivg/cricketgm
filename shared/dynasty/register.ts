import records from '../../data/world-register.json' with { type: 'json' };
import { roll } from '../rng.ts';
import type { Role } from '../types.ts';
import type { DPlayer } from './types.ts';

export const REGISTER_OPENING = 32;
export const INVITATIONS = 3;
export const INVITE_NOTE = 'World scouting invitation';

const established = new Set([
  'India',
  'Australia',
  'England',
  'New Zealand',
  'South Africa',
  'Sri Lanka',
  'Bangladesh',
  'West Indies',
  'Pakistan',
  'Afghanistan',
  'Zimbabwe',
  'Ireland',
]);
export const register = records.map((p) => {
  const id = 'cs-' + p.id;
  const age = Math.max(
    19 + Math.floor(roll(id + 'age') * 8) + Math.min(5, Math.floor(p.games / 15)),
    p.first ? 2026 - p.first + 18 : 0,
  );
  // Regress short samples toward a replacement-level season. These are simulation estimates.
  const production = (p.runs + 18 * p.wickets + 10 * 14) / (p.games + 10);
  const experience = Math.min(5, p.games / 10);
  const competition = established.has(p.country) ? 5 : !p.country ? 2 : 0;
  const ovr = Math.round(Math.min(81, 49 + competition + experience + Math.min(23, 0.76 * production)));
  return {
    ...p,
    id,
    role: p.role as Role,
    born: 2026 - age,
    ovr,
    style: p.role === 'AR' ? ((roll(id + 'spin') < 0.45 ? 'spin' : 'pace') as 'spin' | 'pace') : undefined,
    source: 'scorecard' as const,
  };
});
export const registered = new Map(register.map((p) => [p.id, p]));
export const normalName = (s: string) =>
  s
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
export function eligibleRegister(season: number, known: readonly DPlayer[]) {
  const ids = new Set(known.map((p) => p.id));
  const names = new Set(known.map((p) => normalName(p.name)));
  return register.filter((p) => season - p.born <= 38 && !ids.has(p.id) && !names.has(normalName(p.name)));
}

// Weight form and experience, with room for less familiar competitions and all five roles.
export function registrations(seed: string, season: number, known: readonly DPlayer[]) {
  const target = season === 2027 ? REGISTER_OPENING : 40;
  const ranked = eligibleRegister(season, known)
    .map((p) => ({
      p,
      score: p.ovr + roll(seed + '|' + season + '|scout|' + p.id) * 22,
    }))
    .sort((a, b) => b.score - a.score);
  const selected: typeof register = [];
  const counts = new Map<string, number>();
  const add = (p: (typeof register)[number]) => {
    const group = p.country || p.event;
    if (selected.includes(p) || (counts.get(group) ?? 0) >= 4) return;
    selected.push(p);
    counts.set(group, (counts.get(group) ?? 0) + 1);
  };
  for (const role of ['BAT', 'WK', 'AR', 'SPIN', 'PACE']) {
    for (const { p } of ranked.filter((r) => r.p.role === role).slice(0, 3)) add(p);
  }
  for (const { p } of ranked) {
    if (selected.length >= target) break;
    add(p);
  }
  return selected.map((p) => ({ ...p, entry: season }));
}
