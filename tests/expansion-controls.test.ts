import { expect, it } from 'vitest';
import { expansionOptions, planExpansion } from '../shared/dynasty/management.ts';
import { beginOffseason, finishAuction, joiningIn, lockDecisions, suggestDecisions, setDecisions } from '../shared/dynasty/league.ts';
import { playoffPlaces } from '../shared/dynasty/season.ts';
import { newLeague, runAuction, playSeason, leagueProblems } from './dynasty-helpers.ts';

it('allows managers to defer or cancel unplayed expansion drafts', () => {
  const l = newLeague();
  const fixed = planExpansion(planExpansion(l,null),null);
  expect(expansionOptions(fixed).years).toContain(2028);
  expect(() => planExpansion(fixed,null)).toThrow();
  expect(() => planExpansion(fixed,2029)).toThrow();
  const later = planExpansion(fixed,2031);
  expect(joiningIn(later.rules,later.teams,2028)).toBeNull();
  expect(expansionOptions(later).years[0]).toBe(2034);
  expect(l.rules.expansion.waves).toHaveLength(2);
  expect(leagueProblems(later)).toEqual([]);
});

it('adds two playoff places only after expansion teams actually join', () => {
  const initial = planExpansion(planExpansion(newLeague(),null),null);
  const season = finishAuction(initial,runAuction(initial));
  const planned = planExpansion(season,2028);
  expect(planned.fixtures).toEqual(season.fixtures);
  expect(playoffPlaces(planned)).toBe(4);
  const off = beginOffseason(playSeason(planned));
  const draft = lockDecisions(setDecisions(off,suggestDecisions(off,off.userTeam).decisions));
  expect(draft.phase).toBe('draft');
  expect(Object.keys(draft.teams)).toHaveLength(12);
  expect(playoffPlaces(draft)).toBe(6);
  expect(()=>planExpansion(draft,null)).toThrow();
  expect(leagueProblems(draft)).toEqual([]);
},30000);
