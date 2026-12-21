import { it,expect } from 'vitest';
import { board,enterOffseason } from '../shared/dynasty/jobs.ts';
import { playTo } from './dynasty-helpers.ts';
import { openSave } from '../shared/dynasty/save.ts';

it('switches clubs only on an offer, preserves legacy GM records and separates club funds',()=>{
  const l=playTo(2027);
  const h=l.history[0]!;
  delete h.user.team;
  l.career.academy=3;
  const job=board(l).offers[0]!;
  expect(()=>enterOffseason(l,'nope')).toThrow();
  const next=enterOffseason(l,job.team);
  expect(next.userTeam).toBe(job.team);
  expect(next.history[0]!.user.team).toBe(l.userTeam);
  expect(next.career.academy).toBe(0);
  expect(next.career.clubs?.[l.userTeam]?.academy).toBe(3);
  expect(openSave(JSON.parse(JSON.stringify(next))).ok).toBe(true);
  const lost={...h,champion:'MI',playoffs:[],user:{rank:10,note:'Last'},board:{fans:20,profit:-100,bonus:0}};
  const fired={...l,history:[lost,lost,lost]};
  expect(board(fired).fired).toBe(true);
  expect(()=>enterOffseason(fired)).toThrow(/contract/);
  expect(enterOffseason(fired,board(fired).offers[0]!.team).userTeam).not.toBe(l.userTeam);
});
