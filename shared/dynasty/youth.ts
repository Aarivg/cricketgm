import { z } from 'zod';
import { roll } from '../rng.ts';
import youth from '../../data/real-youth.v1.json' with { type: 'json' };
const clean = (name: string) => name.toLowerCase().replace(/[^a-z]/g, '');

export const startingRating = (seed: string, id: string) => 62 + Math.floor(roll(seed + id + 'base') * 8);

export const YOUTH = youth.players.map((p) => {
  const id = 'youth-' + clean(p.name);
  return {
    ...p,
    id,
    role: z.enum(['BAT', 'WK', 'AR', 'PACE', 'SPIN']).parse(p.role),
    source: youth.sources[p.source]!,
    born: (p.source >= 2 ? 2008 : 2007) + Math.round(roll(id)),
    overseas: p.country !== 'India',
    basePriceLakh: 30,
  };
});
