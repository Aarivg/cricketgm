/**
 * Each year's new faces. Every one is a real cricketer from a published IPL auction list who is not in the 2027 file.
 * The game decides when they join and how good they are; it never invents a person.
 */
import { z } from 'zod';
import raw from '../../data/real-newcomers.v1.json' with { type: 'json' };
import youth from '../../data/real-youth.v1.json' with { type: 'json' };
import rawIndian from '../../data/real-indian-additions.v1.json' with { type: 'json' };
import { roll } from '../rng.ts';
import { profileFor } from './profile.ts';
import type { DPlayer } from './types.ts';

export const NEWCOMERS = z.object({
  id: z.string(), note: z.string(), source: z.string(), sourceUrl: z.url(), retrieved: z.iso.date(),
  players: z.array(z.object({ id: z.string(), name: z.string(), country: z.string(), overseas: z.boolean(), role: z.enum(['BAT', 'WK', 'AR', 'PACE', 'SPIN']), born: z.number().int(), basePriceLakh: z.number().int() })),
}).parse(raw);

/** More real Indian players, so later seasons have enough domestic talent. Each carries its own source. */
export const INDIAN_ADDITIONS = z.object({
  id: z.string(), note: z.string(), sources: z.record(z.string(), z.string()), retrieved: z.iso.date(),
  players: z.array(z.object({
    id: z.string(), name: z.string(), country: z.literal('India'), overseas: z.literal(false), role: z.enum(['BAT', 'WK', 'AR', 'PACE', 'SPIN']),
    born: z.number().int(), basePriceLakh: z.number().int(), source: z.string(), note: z.string(),
  })),
}).parse(rawIndian);

const clean = (name: string) => name.toLowerCase().replace(/[^a-z]/g, '');

export const YOUTH = youth.players.map(p => {
  const id = 'youth-' + clean(p.name);
  return { ...p, id, role: z.enum(['BAT','WK','AR','PACE','SPIN']).parse(p.role), source: youth.sources[p.source]!,
    born: (p.source >= 2 ? 2008 : 2007) + Math.round(roll(id)), overseas: p.country !== 'India', basePriceLakh: 30 };
});
export const LAST_INTAKE = 2027 + Math.ceil(YOUTH.length / 14);

/**
 * The next `size` real players to join, oldest first so that nobody arrives past his prime and younger men have time to grow.
 * Returns fewer, then none, once the list runs out.
 */
export function newcomersFor(season: number, size: number, known: readonly DPlayer[], seed: string, indian = 0): DPlayer[] {
  const ids = new Set(known.map((p) => p.id)), names = new Set(known.map((p) => clean(p.name)));
  const order = <T extends { id: string; name: string; born: number }>(list: readonly T[], n: number) => list.filter((p) => !ids.has(p.id) && !names.has(clean(p.name)))
    .map((p) => ({ p, at: p.born + 4 * roll(`${seed}|${p.id}|joins`) })).sort((a, b) => a.at - b.at || (a.p.id < b.p.id ? -1 : 1)).slice(0, n);
  const main = order(NEWCOMERS.players, size);
  // The Indian additions join on a quota of their own, so they are spread across every season to the end.
  const taken = new Set(main.map(({ p }) => clean(p.name)));
  const extra = order(INDIAN_ADDITIONS.players.filter((p) => !taken.has(clean(p.name))), indian);
  // Spread the remaining cohort evenly, including saves upgraded mid-career.
  const remaining = order(YOUTH, YOUTH.length);
  const intake = remaining.slice(0, Math.ceil(remaining.length / Math.max(1, LAST_INTAKE - season + 1)));
  return [...main, ...extra, ...intake].map(({ p }): DPlayer => {
      const x = (what: string) => roll(`${seed}|${p.id}|${what}`);
      const age = season - p.born;
      // Reserve price sets the level, then a seeded roll: the same man can turn out a regular in one dynasty and a star in another.
      const level = p.basePriceLakh >= 150 ? 73 : p.basePriceLakh >= 75 ? 69 : 61;
      const peak = Math.round(level + x('level') * 10 + (x('gem') < 0.22 ? 9 : 0));
      const main = Math.round(peak - Math.max(0, 26 - age) * 1.4);
      const potential = Math.min(94, Math.max(main, peak + Math.round(Math.max(0, 30 - age) * (0.5 + x('potential')))));
      const side = Math.round(8 + x('side') * 18);
      const bowler = p.role === 'PACE' || p.role === 'SPIN';
      const bat = bowler ? side : main;
      const bowl = bowler ? main : p.role === 'AR' ? Math.round(main - 2 + x('tilt') * 4) : 0;
      return {
        profile: profileFor({ id: p.id, age, bat, bowl }, seed),
        id: p.id, name: p.name, international: [], role: p.role, overseas: p.overseas, country: p.country, sourcedRole: null, origin: 'newcomer', ratingBasis: 'role-based', joined: season,
        age, bat, bowl,
        bowlStyle: p.role === 'PACE' ? 'pace' : p.role === 'SPIN' ? 'spin' : p.role === 'AR' ? (x('style') < 0.5 ? 'pace' : 'spin') : null,
        potential, form: 0, basePrice: p.basePriceLakh, availableAfter: null, contract: null, retired: null, unsigned: 0, injury: null, ratings: [], progress: [], seasons: [],
      };
    });
}
