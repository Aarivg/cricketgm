/** Turns owners' private limits into bids: who raises next, and how long they take over it. */
import { leadingBid, nextBid, teamBlock, timing } from './engine.ts';
import { roll } from './rng.ts';
import type { AuctionState, TeamId } from './types.ts';

export interface AiMove { teamId: TeamId; amount: number; lotId: string; delayMs: number; requestId: string }

/** The most a team would pay for the player up now. 0 means not interested. */
export type LimitFn = (s: AuctionState, teamId: TeamId) => number;

/** The next AI bid on this lot, if any AI team is still in. Same state and seed always give the same move. */
export function chooseAiMove(s: AuctionState, aiTeams: readonly TeamId[], limitOf: LimitFn): AiMove | null {
  const lot = s.lot;
  if (s.phase !== 'live' || s.pausedRemaining !== null || !lot || lot.status !== 'open') return null;
  const amount = nextBid(lot);
  const lead = leadingBid(lot)?.teamId;
  const n = lot.bids.length;
  const keen = aiTeams
    .filter((id) => id !== lead && !teamBlock(s, id, amount))
    .map((id) => ({ id, limit: limitOf(s, id) }))
    .filter((c) => c.limit >= amount)
    .map((c) => ({ ...c, pull: (c.limit / amount) * (0.6 + 0.8 * roll(`${s.seed}|${lot.id}|${n}|${c.id}`)) }))
    .sort((a, b) => b.pull - a.pull || a.id.localeCompare(b.id));
  const pickOne = keen[0];
  if (!pickOne) return null;
  const t = timing(s);
  // Comfortable bids come quickly; bids near the limit take longer.
  const stretch = Math.min(1, amount / pickOne.limit);
  const mix = 0.5 * stretch + 0.5 * roll(`${s.seed}|${lot.id}|${n}|delay`);
  return {
    teamId: pickOne.id, amount, lotId: lot.id, requestId: `ai-${lot.id}-${n}`,
    delayMs: Math.round(t.aiMinMs + (t.aiMaxMs - t.aiMinMs) * mix),
  };
}

