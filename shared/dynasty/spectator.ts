import { createAuction } from '../engine.ts';
import { playInstantly } from '../runner.ts';
import { ownerValuation } from './owners.ts';
import { board, enterOffseason } from './jobs.ts';
import {
  finishAuction,
  finishDraft,
  lockDecisions,
  setDecisions,
  suggestDecisions,
  playMatch,
  RuleError,
} from './league.ts';
import { openSave } from './save.ts';
import type { League } from './types.ts';
export function observeYear(source: League): League {
  let l = structuredClone(source);
  if (l.phase === 'recap') {
    const review = board(l);
    l = enterOffseason(l, review.fired ? review.offers[0]?.team : l.userTeam);
  }
  if (l.phase === 'offseason') l = lockDecisions(setDecisions(l, suggestDecisions(l, l.userTeam).decisions));
  if (l.phase === 'draft') l = finishDraft(l);
  if (l.phase === 'auction') {
    const auction = createAuction(
      { seed: l.auction!.seed, pace: 'standard', breaks: false, now: 0 },
      l.auction!.setup,
    );
    const value = ownerValuation(l, () => []);
    l = finishAuction(
      l,
      playInstantly(
        auction,
        Object.keys(l.teams),
        () => false,
        0,
        (s, t) => value(s, t).limit,
      ),
    );
  }
  const team = l.teams[l.userTeam]!;
  l.teams[l.userTeam] = { ...team, lineup: null, subs: null };
  while (l.phase === 'season' || l.phase === 'playoffs') l = playMatch(l);
  const checked = openSave(l);
  if (!checked.ok) throw new RuleError(checked.message);
  return checked.league;
}
