import { it, expect } from 'vitest';
import { beginOffseason } from '../shared/dynasty/league.ts';
import { agentTerms, tradeList, windowPlayers } from '../shared/dynasty/career.ts';
import { listForTrade, offerContract, thirdClubOptions } from '../shared/dynasty/management.ts';
import { playTo, leagueProblems } from './dynasty-helpers.ts';

it('moves all three players together and rejects an invalid third club', () => {
  const year = beginOffseason(playTo(2028));
  const give = tradeList(year,year.userTeam).find(p=>!p.overseas)!;
  const l = listForTrade(year,give.id);
  const p = windowPlayers(l).find(q=>q.contract && !q.overseas)!;
  const third = thirdClubOptions(l,p,give)[0]!;
  const offer = (via:string)=>offerContract(l,p.id,agentTerms(l,p).ask,[give.id],undefined,via);
  expect(()=>offer(p.id)).toThrow(/Third club/);
  const result = offer(third.id);
  expect(result.players[give.id]!.contract!.teamId).toBe(third.contract!.teamId);
  expect(result.players[third.id]!.contract!.teamId).toBe(p.contract!.teamId);
  expect(result.players[p.id]!.contract!.teamId).toBe(l.userTeam);
  expect(result.career.tradeBlock).toEqual([]);
  expect(leagueProblems(result)).toEqual([]);
},60000);
