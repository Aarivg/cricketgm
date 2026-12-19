import { expect, it } from 'vitest';
import { forecast } from '../shared/dynasty/match.ts';
import { DEFAULT_RULES } from '../shared/dynasty/rules.ts';

it('varies strips and local dew while matching the seeded preview', () => {
  const sample = (id:string) => Array.from({length:100}, (_,i) => forecast('x|match|2028-'+i,id,DEFAULT_RULES));
  const gt = sample('GT');
  expect(gt).toEqual(sample('GT'));
  expect(gt.some(g=>g.text.includes('Red soil'))).toBe(true);
  expect(gt.some(g=>g.text.includes('Black soil'))).toBe(true);
  expect(sample('MI').filter(g=>g.dew).length).toBeGreaterThan(sample('RR').filter(g=>g.dew).length);
});
