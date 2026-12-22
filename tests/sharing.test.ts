import { it, expect } from 'vitest';
import { newLeague, runAuction } from './dynasty-helpers.ts';
import { finishAuction } from '../shared/dynasty/league.ts';
import { openSave } from '../shared/dynasty/save.ts';
import { findTrade, completeTrade } from '../shared/dynasty/trades.ts';
import { salaryAt } from '../shared/dynasty/clubStats.ts';
import { finances } from '../shared/dynasty/career.ts';
it('conserves wages and releases unearned bonus reserves', () => {
  const start = newLeague();
  const l = finishAuction(start, runAuction(start));
  const deal = findTrade(l, 'Swap')!;
  const id = deal.give[0]!,
    salary = l.players[id]!.contract!.salary;
  const signed = completeTrade(l, { ...deal, share: 25, clause: 'title', bonus: 100 });
  expect(signed.career.budget).toBe(l.career.budget - 100);
  expect(salaryAt(signed, id, 2027, l.userTeam)).toBe(Math.round(salary * 0.25));
  expect(salaryAt(signed, id, 2027, deal.partner)).toBe(salary - Math.round(salary * 0.25));
  expect(openSave(signed).ok).toBe(true);
  expect(finances(signed).profit).toBe(finances(completeTrade(l, { ...deal, share: 25 })).profit);
  expect(() => completeTrade(l, { ...deal, share: 51 })).toThrow();
}, 60000);
