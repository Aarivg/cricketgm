import { expect, it } from 'vitest';
import { makeSchedule, nextPlayoff, standings } from '../shared/dynasty/season.ts';
import { DEFAULT_RULES as rules } from '../shared/dynasty/rules.ts';
import type { MatchResult } from '../shared/dynasty/types.ts';

it.each([12,14])('reseeds both wild cards for %i clubs', size => {
  const ids = Array.from({length:size},(_,i)=>String(i+1).padStart(2,'0'));
  for (const upset of [true,false]) {
    const games = makeSchedule(ids,2031,'bracket',rules);
    const rows = standings(ids,games,rules);
    for (const [a,b] of [[3,6],[4,5],[1,upset?6:4],[2,upset?4:3],[1,2]] as const) {
      const f = nextPlayoff(rows,games,2031,rules)!;
      expect([f.home,f.away]).toEqual([ids[a-1],ids[b-1]]);
      games.push({...f,result:{winner:upset && a===3 ? f.away : f.home} as MatchResult});
    }
    expect(nextPlayoff(rows,games,2031,rules)).toBeNull();
  }
});
