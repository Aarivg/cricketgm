import { overall } from './lineup.ts';
import { ratingValue } from './owners.ts';
import type { DPlayer } from './types.ts';

/** Minimum return in lakh for a marquee contract, before counting players coming back. */
export function starFloor(p: DPlayer) {
  const ovr = overall(p), salary = p.contract?.salary ?? 0;
  if (ovr < 80 && salary < 1200) return 0;
  return Math.round(Math.max(1000, 1050 + (ovr-80)*115, salary*.85));
}

/** Contract rights cost more for young starters under team control. Rentals lose value late. */
export function rights(p: DPlayer, year: number, remaining: number) {
  const ovr = overall(p), value = ratingValue(ovr);
  const term = p.contract!.until > year ? 1.1 : .60 + .4 * remaining;
  const age = p.age <= 25 ? 1.13 : p.age >= 34 ? .83 : 1;
  const cost = Math.max(.75, Math.min(1.1, 1 + (value - p.contract!.salary) / 3000));
  const premium = Math.max(0,ovr-74) * 130;
  return Math.max(starFloor(p), (.35 * value + premium) * term * age * cost * (1 + p.form * .03));
}
