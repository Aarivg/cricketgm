/** AI owners for single auctions and live rooms. The same owners as Dynasty, looking at the same real players. */
import type { LimitFn } from './ai.ts';
import { DATASET } from './data.ts';
import { createLeague } from './dynasty/league.ts';
import { marketPrice, ownerValuation } from './dynasty/owners.ts';
import { DEFAULT_RULES } from './dynasty/rules.ts';
import { RULES } from './data.ts';
import type { Player, TeamId } from './types.ts';

/** One set of owners per auction. `humans` are the teams no AI bids for, read fresh on every lot. */
export function quickOwners(humans: () => readonly TeamId[] = () => []): LimitFn {
  let seed: string | null = null, value: ReturnType<typeof ownerValuation> | null = null;
  return (s, teamId) => {
    if (!value || seed !== s.seed) {
      seed = s.seed;
      value = ownerValuation(createLeague({ id: 'quick', name: 'Single auction', seed: s.seed, userTeam: DATASET.teams[0]!.id }), humans);
    }
    return value(s, teamId).limit;
  };
}

/** The going rate for a rating in this auction, in lakhs. Used by the results screen to judge your buys. */
export const marketValue = (p: Pick<Player, 'rating'>): number => Math.round((marketPrice(p.rating, RULES.scoring.value.mid, DEFAULT_RULES) * RULES.scoring.value.level) / 5) * 5;
