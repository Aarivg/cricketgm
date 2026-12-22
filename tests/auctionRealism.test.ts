import { expect, it } from 'vitest';
import { recentImpact, scarcityPremium, upgrade } from '../shared/dynasty/auctionMarket.ts';
import type { SeasonStats } from '../shared/dynasty/types.ts';

it('rewards sustained run scoring, wickets and scarce roles without chasing one cameo',()=>{
  const cameo = {runs:20,balls:10,outs:0,bowlBalls:0,conceded:0,wkts:0} as SeasonStats;
  expect(recentImpact()).toBe(0);
  expect(recentImpact(cameo)).toBeLessThan(recentImpact({...cameo,runs:400,balls:200,outs:8}));
  expect(recentImpact({...cameo,bowlBalls:200,conceded:250,wkts:16})).toBeGreaterThan(recentImpact(cameo));
  expect(scarcityPremium(5,1)).toBeGreaterThan(scarcityPremium(5,6));
});

it('distinguishes a new starter from a meaningful upgrade to cover',()=>{
  const role = [84,77,69];
  expect(upgrade(79,role,2,5)).toBe('starter');
  expect(upgrade(75,role,2,5)).toBe('depth');
  expect(upgrade(73,role,2,5)).toBeNull();
});
