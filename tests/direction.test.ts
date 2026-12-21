import { it,expect } from 'vitest';
import { direction,timelineFit } from '../shared/dynasty/direction.ts';
import { newLeague } from './dynasty-helpers.ts';
import type { SeasonRecord } from '../shared/dynasty/types.ts';

it('pivots from rebuilding to contending and changes contract values',()=>{
  const l=newLeague();
  const h={table:[{teamId:'MI',played:14,wins:4,rank:9}],playoffs:[]} as unknown as SeasonRecord;
  expect(direction({...l,history:[h,h]},'MI').mode).toBe('Rebuild');
  const good={...h,playoffs:[{home:'MI'}]} as SeasonRecord;
  expect(direction({...l,history:[h,good]},'MI').mode).toBe('Contend');
  const p={...Object.values(l.players)[0]!,age:22};
  expect(timelineFit('Rebuild',p,2028)).toBeGreaterThan(timelineFit('Contend',p,2028));
  expect(timelineFit('Rebuild',{...p,age:34},2028)).toBeLessThan(1);
});
