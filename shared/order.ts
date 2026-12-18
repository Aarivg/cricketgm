/**
 * The running order of every auction: the best players first. Players are called in rating tiers, highest rating first
 * within a tier. Role only breaks ties, then base price, then id, so the same pool always gives the same order.
 */
import { ROLES, type LotEntry, type Role } from './types.ts';

export interface Callable { playerId: string; role: Role; rating: number; basePrice: number; overseas: boolean }

/** Lowest rating in each tier, best first. Everyone below the last one is in a final tier. */
export const CALL_TIERS = [80, 77, 74, 70, 65, 60] as const;
/** Tiers bigger than this are called in parts, so "Next set" never skips a hundred players at once. */
export const PART_SIZE = 30;

const tierName = (i: number) =>
  i === 0 ? `Marquee: rated ${CALL_TIERS[0]} and over`
    : i < CALL_TIERS.length ? `Rated ${CALL_TIERS[i]} to ${CALL_TIERS[i - 1]! - 1}`
      : `Rated under ${CALL_TIERS[CALL_TIERS.length - 1]}`;

export function callOrder(list: readonly Callable[]): { order: LotEntry[]; setNames: Record<string, string> } {
  const tierOf = (r: number) => { const i = CALL_TIERS.findIndex((t) => r >= t); return i < 0 ? CALL_TIERS.length : i; };
  const sorted = [...list].sort((a, b) => b.rating - a.rating || ROLES.indexOf(a.role) - ROLES.indexOf(b.role)
    || b.basePrice - a.basePrice || (a.playerId < b.playerId ? -1 : a.playerId > b.playerId ? 1 : 0));
  const order: LotEntry[] = [], setNames: Record<string, string> = {};
  for (let t = 0; t <= CALL_TIERS.length; t++) {
    const tier = sorted.filter((x) => tierOf(x.rating) === t);
    const parts = Math.ceil(tier.length / PART_SIZE);
    for (let k = 0; k < parts; k++) {
      const id = parts > 1 ? `T${t + 1}.${k + 1}` : `T${t + 1}`;
      setNames[id] = parts > 1 ? `${tierName(t)}, part ${k + 1} of ${parts}` : tierName(t);
      // Parts of one tier share its players evenly, so the last part is not a handful of stragglers.
      for (const x of tier.slice(Math.round((k * tier.length) / parts), Math.round(((k + 1) * tier.length) / parts))) {
        order.push({ playerId: x.playerId, setId: id, basePrice: x.basePrice, overseas: x.overseas });
      }
    }
  }
  return { order, setNames };
}
