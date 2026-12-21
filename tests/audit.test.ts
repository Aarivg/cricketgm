import { it,expect } from 'vitest';
import { tradeReviews } from '../shared/dynasty/audit.ts';
import { newLeague } from './dynasty-helpers.ts';

it('separates pre-trade production and wages from the return on a cash acquisition',()=>{
  const l=newLeague(),p=Object.values(l.players).find(p=>p.contract?.teamId==='MI')!;
  p.contract={...p.contract!,salary:300};
  const line={season:l.season,teamId:'MI',m:3,inn:3,balls:35,outs:2,runs:55,hs:30,fours:0,sixes:0,bowlBalls:0,conceded:0,wkts:0,bestW:0,bestR:0};
  p.seasons=[{...line,m:8,runs:300,stints:[{...line,teamId:'DC',m:5,runs:245},line]}];
  l.trades=[{season:l.season,club:'DC',partner:'MI',give:[p.id],get:[],cash:-500,date:'2027-05-01',earned:{[p.id]:100}}];
  const review=tradeReviews(l)[0]!;
  expect(review.verdict).toMatch(/early/);
  expect(review.sides.find(s=>s.team==='MI')).toMatchObject({runs:55,matches:3,cost:200,cash:-500});
  expect(review.sides.find(s=>s.team==='DC')).toMatchObject({runs:0,cash:500});
});
