import { createAuction } from '../shared/engine.ts';
import { playInstantly } from '../shared/runner.ts';
import { createLeague, finishAuction, beginOffseason, finishDraft, lockDecisions, setDecisions, simulate, suggestDecisions } from '../shared/dynasty/league.ts';
import { ownerValuation } from '../shared/dynasty/owners.ts';
import { leagueProblems } from '../shared/dynasty/save.ts';
import type { League } from '../shared/dynasty/types.ts';
import type { AuctionState } from '../shared/types.ts';

export const newLeague = (seed = 'alpha', userTeam = 'CSK') => createLeague({ id: 'test', name: 'Test', seed, userTeam });
export const openAuction = (l: League): AuctionState => createAuction({ seed: l.auction!.seed, pace: 'standard', breaks: false, now: 0 }, l.auction!.setup);
/** Plays the auction out instantly. `sitOut` teams never bid. */
export function runAuction(l: League, sitOut: string[] = [], from = openAuction(l)): AuctionState {
  const v = ownerValuation(l, () => sitOut);
  return playInstantly(from, Object.keys(l.teams).filter((t) => !sitOut.includes(t)), () => false, 0, (s, t) => v(s, t).limit);
}
export function playSeason(l: League): League {
  while (l.phase === 'season' || l.phase === 'playoffs') for (const n of simulate(l, 'playoffs')) l = n;
  return l;
}
/** Locks the squads and, in an expansion year, runs the draft. */
export function lockAndDraft(l: League): League {
  l = lockDecisions(l);
  return l.phase === 'draft' ? finishDraft(l) : l;
}
export function toAuction(l: League): League {
  l = beginOffseason(l);
  return lockAndDraft(setDecisions(l, suggestDecisions(l, l.userTeam).decisions));
}
export function playTo(season: number, l = newLeague(), check?: (l: League) => void): League {
  for (;;) {
    check?.(l); l = finishAuction(l, runAuction(l));
    check?.(l); l = playSeason(l);
    check?.(l);
    if (l.season >= season) return l;
    l = toAuction(l);
  }
}
export { leagueProblems };
