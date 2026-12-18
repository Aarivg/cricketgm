import { DATASET, player } from '../shared/data.ts';
import { advance, createAuction, placeBid, settle } from '../shared/engine.ts';
import { chooseAiMove } from '../shared/ai.ts';
import { quickOwners } from '../shared/quick.ts';
import { TEAM_IDS } from '../shared/data.ts';
import type { AuctionState, TeamId, TeamState } from '../shared/types.ts';

export const T0 = 1_000_000;
export const fresh = (over: Partial<Parameters<typeof createAuction>[0]> = {}) =>
  createAuction({ seed: 'test', pace: 'standard', breaks: false, now: T0, ...over });

let n = 0;
export const bid = (s: AuctionState, teamId: TeamId, amount: number, now = T0 + 100, requestId = `r${n++}`, lotId = s.lot!.id) =>
  placeBid(s, { teamId, amount, requestId, lotId }, now);

export const patchTeam = (s: AuctionState, id: TeamId, patch: Partial<TeamState>): AuctionState =>
  ({ ...s, teams: { ...s.teams, [id]: { ...s.teams[id]!, ...patch } } });

/** The first lot, swapped for the first pool player matching `want`. */
export function withLot(s: AuctionState, want: (p: ReturnType<typeof player>) => boolean): AuctionState {
  const at = s.order.findIndex((o) => want(player(o.playerId)));
  const o = s.order[at]!;
  return { ...s, lot: { ...s.lot!, ...o, index: at, id: `L${at + 1}` } };
}
export const base = (s: AuctionState) => player(s.lot!.playerId).basePrice!;

/** Plays a whole auction with AI in every seat, without real time passing. */
export function playOut(seed: string, check?: (s: AuctionState) => void): AuctionState {
  let now = T0;
  const limitOf = quickOwners();
  let s = createAuction({ seed, pace: 'standard', breaks: false, now });
  while (s.phase !== 'complete') {
    const m = chooseAiMove(s, TEAM_IDS, limitOf);
    if (m && now + m.delayMs < s.lot!.deadline) {
      now += m.delayMs;
      const r = placeBid(s, m, now);
      if (!r.outcome.ok) throw new Error(r.outcome.message);
      s = r.state;
    } else {
      now = s.lot!.deadline;
      s = s.lot!.status === 'open' ? settle(s, now) : advance(s, now);
    }
    check?.(s);
  }
  return s;
}
export { DATASET };
