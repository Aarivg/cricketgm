import { expect,it } from 'vitest';
import { findPackages } from '../shared/dynasty/finder.ts';
import { finishAuction } from '../shared/dynasty/league.ts';
import { squadOf } from '../shared/dynasty/owners.ts';
import { reviewTrade } from '../shared/dynasty/trades.ts';
import { newLeague,runAuction } from './dynasty-helpers.ts';

it('returns only executable quotes for the selected package and respects role filters',()=>{
  const start=newLeague(),l=finishAuction(start,runAuction(start));
  const give=[squadOf(l,l.userTeam).find(p=>!p.overseas&&!p.availableAfter)!.id];
  const offers=findPackages(l,give,'Fit');
  expect(offers.length).toBeGreaterThan(0);
  for(const {offer} of offers){
    expect(offer.give).toEqual(give);
    expect(reviewTrade(l,offer).issue).toBe('');
  }
  for(const {offer} of findPackages(l,give,'Youth','PACE')){
    expect(offer.get.some(id=>l.players[id]!.role==='PACE')).toBe(true);
    expect(offer.get.some(id=>l.players[id]!.age<=25)).toBe(true);
  }
  expect(findPackages({...l,phase:'playoffs'},give,'Fit')).toEqual([]);
});
