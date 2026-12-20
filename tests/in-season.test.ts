import { expect, it } from 'vitest';
import { finances } from '../shared/dynasty/career.ts';
import { clubSeason, salaryAt } from '../shared/dynasty/clubStats.ts';
import { beginOffseason, finishAuction, leaders, lineupFor, nextUserFixture, playMatch, setLineup } from '../shared/dynasty/league.ts';
import { makeExport, readExport } from '../shared/dynasty/save.ts';
import { completeTrade, findTrade, reviewTrade, tradeBudget } from '../shared/dynasty/trades.ts';
import { leagueProblems, newLeague, playSeason, runAuction } from './dynasty-helpers.ts';

function midseason() {
  const initial = newLeague('a','DC');
  let l = finishAuction(initial,runAuction(initial));
  for (let i = 0; i < 15; i++) l = playMatch(l);
  return l;
}
const l = midseason();
const buy = findTrade(l,'Buy')!, sell = findTrade(l,'Sell')!, swap = findTrade(l,'Swap')!;

it('buys and sells for club funds while counting full salaries against the purse', () => {
  expect(buy.cash).toBeGreaterThan(0);
  expect(sell.cash).toBeLessThan(0);
  for (const offer of [buy,sell]) {
    const next = completeTrade(l,offer);
    const id = (offer.give[0] ?? offer.get[0])!;
    const salary = l.players[id]!.contract!.salary;
    const debit = offer.give.length ? -salary : salary;
    expect(next.teams.DC!.purse).toBe(l.teams.DC!.purse - debit);
    expect(next.teams[offer.partner]!.purse).toBe(l.teams[offer.partner]!.purse + debit);
    expect(next.career.budget).toBe(l.career.budget - offer.cash);
    expect(tradeBudget(next,offer.partner)).toBe(tradeBudget(l,offer.partner) + offer.cash);
    expect(next.players[id]!.contract).toMatchObject({ salary, until: l.players[id]!.contract!.until,
      teamId: offer.give.length ? offer.partner : 'DC' });
    expect(salaryAt(next,id,l.season,'DC') + salaryAt(next,id,l.season,offer.partner)).toBe(salary);
    expect(leagueProblems(next)).toEqual([]);
    const end = playSeason(next);
    const books = finances(end);
    expect(end.career.budget).toBe(Math.max(0,l.career.budget + books.profit) + books.bonus);
  }
},30000);

it('negotiates a player plus cash and rejects a stale second transfer', () => {
  const draft = { ...buy, give: sell.give, cash: 0 };
  const quote = reviewTrade(l,draft);
  if (!quote.ok) throw Error(quote.issue);
  expect(quote.counter).toBeGreaterThan(0);
  expect(quote.counter).toBeLessThan(buy.cash);
  expect(() => completeTrade(l,draft)).toThrow(/terms/);
  const next = completeTrade(l,{ ...draft, cash: quote.counter });
  expect(() => completeTrade(next,draft)).toThrow(/current squads/);
  expect(() => completeTrade(next,{ ...draft, get: draft.give, give: draft.get })).toThrow(/already moved/);
  expect(next.transactions.length).toBe(l.transactions.length + 2);
  expect(l.trades).toBeUndefined();
});

it('preserves results, splits club records, resets a traded starter and keeps a single cap total after reload', () => {
  expect(swap.cash).toBe(0);
  const ids = lineupFor(l,'DC',nextUserFixture(l)!.date).ids;
  expect(ids).toContain(swap.give[0]);
  const next = completeTrade(setLineup(l,ids),swap);
  expect(next.teams.DC!.lineup).toBeNull();
  expect(next.fixtures).toEqual(l.fixtures);
  const end = playSeason(next);
  const save = readExport(makeExport(end,null,'2027-06-01'));
  if (!save.ok) throw Error(save.message);
  expect(save.league.trades?.filter(t => t.club === l.userTeam)).toEqual(next.trades);
  for (const id of [...swap.get,...swap.give]) {
    const p = save.league.players[id]!;
    const a = clubSeason(p,l.season,'DC')!, b = clubSeason(p,l.season,swap.partner)!;
    expect(p.seasons).toHaveLength(1);
    for (const key of ['runs','m','wkts','balls','bowlBalls','catches'] as const) {
      expect(p.seasons[0]![key]).toBe(a[key]! + b[key]!);
    }
    expect(leaders(save.league,l.season,'runs').find(r => r.p.id === id)!.s.runs).toBe(a.runs+b.runs);
    expect(leaders(save.league,l.season,'runs','DC').find(r => r.p.id === id)!.s.runs).toBe(a.runs);
    const later = beginOffseason(save.league);
    expect(salaryAt(later,id,l.season,'DC') + salaryAt(later,id,l.season,swap.partner)).toBe(l.players[id]!.contract!.salary);
    expect(leagueProblems(later)).toEqual([]);
  }
},30000);

it('blocks illegal money, duplicate players, injured players, exhausted salary room and closed windows', () => {
  expect(() => completeTrade(l,{ ...buy,cash: .1 })).toThrow(/whole lakhs/);
  expect(() => completeTrade(l,{ ...buy,cash: l.career.budget + 1 })).toThrow(/afford/);
  expect(() => completeTrade(l,{ ...sell,cash: -100000 })).toThrow(/terms/);
  expect(() => completeTrade(l,{ ...buy,get: [] })).toThrow(/Choose players/);
  expect(() => completeTrade(l,{ ...buy,get: [...buy.get,...buy.get] })).toThrow(/different players/);
  const hurt = structuredClone(l);
  hurt.players[buy.get[0]!]!.injury = { what:'strain', kind:'short', left:1, matches:1, since:l.fixtures[0]!.id };
  expect(() => completeTrade(hurt,buy)).toThrow(/unavailable/);
  expect(() => completeTrade({ ...l, teams: { ...l.teams, DC: { ...l.teams.DC!, purse: 0 } } },buy)).toThrow(/salary room/);
  expect(() => completeTrade({ ...l, phase:'playoffs' },swap)).toThrow(/match left/);
  expect(() => completeTrade({ ...l, fixtures:l.fixtures.filter(f => f.home !== buy.partner && f.away !== buy.partner) },buy)).toThrow(/match left/);
});
