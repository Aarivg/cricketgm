import { field, level, price } from './era.ts';
import { profileFor } from './profile.ts';
import type { DPlayer } from './types.ts';
export function archiveClass(year: number, seed: string, known: Record<string, DPlayer> = {}): DPlayer[] {
  return field(year)
    .filter((p) => !known[p.id])
    .map((p) => {
      const role = p.role as DPlayer['role'],
        age = year - p.born;
      const strength = Math.min(95, Math.max(40, level(p, year)));
      const bat = role === 'AR' ? strength - 4 : role === 'PACE' || role === 'SPIN' ? 20 : strength;
      const bowl = role === 'AR' ? strength - 4 : role === 'PACE' || role === 'SPIN' ? strength : 0;
      return {
        id: p.id,
        name: p.name,
        country: p.overseas ? null : 'India',
        overseas: p.overseas,
        role,
        age,
        bat,
        bowl,
        bowlStyle: role === 'SPIN' ? 'spin' : bowl ? 'pace' : null,
        potential: Math.min(95, strength + Math.max(0, 27 - age)),
        profile: profileFor({ id: p.id, age, bat, bowl }, seed),
        origin: 'newcomer',
        ratingBasis: 'game-estimate',
        joined: year,
        sourcedRole: null,
        international: [],
        availableAfter: null,
        contract: null,
        retired: null,
        basePrice: Math.min(200, Math.max(30, Math.round(price(p, year) / 10))),
        form: 0,
        unsigned: 0,
        injury: null,
        ratings: [],
        progress: [],
        seasons: [],
      };
    });
}
