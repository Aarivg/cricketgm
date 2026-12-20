import { expect, it } from 'vitest';
import { finances } from '../shared/dynasty/career.ts';
import { salaryAt } from '../shared/dynasty/clubStats.ts';
import { beginOffseason, finishAuction, playMatch, simulate } from '../shared/dynasty/league.ts';
import { newsroom } from '../shared/dynasty/news.ts';
import { squadOf } from '../shared/dynasty/owners.ts';
import { makeExport, openSave, readExport } from '../shared/dynasty/save.ts';
import { completeRivalTrade, completeTrade, declineOffer, inbox, reviewTrade, tradeBudget } from '../shared/dynasty/trades.ts';
import { leagueProblems, newLeague, playSeason, runAuction } from './dynasty-helpers.ts';

const a = newLeague('a','DC');
const start = finishAuction(a,runAuction(a));
let first = start;
while (first.phase === 'season' && !inbox(first).length) first = playMatch(first);
const call = inbox(first)[0]!;

it('pauses a fast sim on a new actionable offer, survives export and never signs on the manager’s behalf', () => {
  let l = start, stop = '';
  while (l.phase === 'season' && !inbox(l).length) {
    const sim = simulate(l,'playoffs');
    for (;;) {
      const step = sim.next();
      if (step.done) { stop = step.value; break; }
      l = step.value;
    }
  }
  expect(stop).toMatch(/sent a trade offer/);
  expect(inbox(l)).toEqual([call]);
  const save = readExport(makeExport(l,null,'2027-04-01'));
  if (!save.ok) throw Error(save.message);
  expect(inbox(save.league)).toEqual([call]);
  expect(reviewTrade(save.league,call).issue).toBe('');
  expect(squadOf(l,l.userTeam).map(p => p.id)).toEqual(squadOf(start,l.userTeam).map(p => p.id));
  expect(() => completeRivalTrade(l,l.userTeam,call,'')).toThrow(/approval/);
  expect(() => completeRivalTrade(l,call.partner,{ ...call, partner: l.userTeam },'')).toThrow(/approval/);
});

it('accepts confirmed deals and negotiates fees only within the bidding club’s range', () => {
  expect(call.cash).toBeGreaterThan(call.limit);
  expect(() => completeTrade(first,{ ...call, cash: call.limit-1 },call.id)).toThrow(/terms/);
  for (const cash of [call.cash,call.limit]) {
    const signed = completeTrade(first,{ ...call, cash },call.id);
    expect(signed.career.budget).toBe(first.career.budget - cash);
    expect(tradeBudget(signed,call.partner)).toBe(tradeBudget(first,call.partner) + cash);
    expect(signed.inquiries![0]!.status).toBe('accepted');
    expect(signed.trades!.at(-1)).toMatchObject({ club: first.userTeam, partner: call.partner, cash });
    expect(leagueProblems(signed)).toEqual([]);
    expect(() => completeTrade(signed,call,call.id)).toThrow(/closed/);
  }
});

it('respects declines, expires unattended bids and withdraws them if a player becomes unavailable', () => {
  const declined = declineOffer(first,call.id);
  expect(inbox(declined)).toEqual([]);
  expect(declined.teams).toEqual(first.teams);
  expect(() => completeTrade(declined,call,call.id)).toThrow(/closed/);
  let later = first;
  while (inbox(later).length && later.phase === 'season') later = playMatch(later);
  expect(later.inquiries![0]!.status).toBe('expired');
  expect(later.fixtures.filter(f => f.result).at(-1)?.round).toBe(call.deadline);
  expect(() => completeTrade(later,call,call.id)).toThrow(/closed/);
  let hurt = structuredClone(first);
  hurt.players[call.give[0]!]!.injury = { what:'strain', kind:'long', left:6, matches:6, since:call.id };
  expect(() => completeTrade(hurt,call,call.id)).toThrow(/unavailable/);
  while (inbox(hurt).length && hurt.phase === 'season') hurt = playMatch(hurt);
  expect(hurt.inquiries![0]!.status).toBe('withdrawn');
});

it('settles rival transfers independently, preserves payroll and clears the inbox before the next season', () => {
  const end = playSeason(first);
  const deals = end.trades!;
  expect(deals.length).toBeGreaterThan(0);
  expect(inbox(end)).toEqual([]);
  expect(finances(end).sales).toBe(0);
  expect(finances(end).payroll).toBe(finances(start).payroll);
  const clubs = Object.keys(end.teams).filter(id => id !== end.userTeam);
  expect(clubs.reduce((n,id) => n+tradeBudget(end,id),0)).toBe(1000 * clubs.length);
  for (const id of clubs) {
    expect(tradeBudget(end,id)).toBeGreaterThanOrEqual(0);
    expect(deals.filter(t => [t.club,t.partner].includes(id)).length).toBeLessThanOrEqual(2);
  }
  for (const t of deals) {
    expect([t.club,t.partner]).not.toContain(end.userTeam);
    expect(t.reason).toBeTruthy();
    for (const id of [...t.give,...t.get]) {
      expect(end.players[id]!.contract!.teamId).toBe(t.give.includes(id) ? t.partner : t.club);
      expect(salaryAt(end,id,end.season,t.club) + salaryAt(end,id,end.season,t.partner)).toBe(start.players[id]!.contract!.salary);
    }
  }
  expect(newsroom(end).some(x => x.tag === 'Trade confirmed')).toBe(true);
  expect(newsroom(end,true).some(x => x.tag === 'Trade confirmed')).toBe(false);
  expect(leagueProblems(end)).toEqual([]);
  const save = readExport(makeExport(end,null,'2027-06-01'));
  if (!save.ok) throw Error(save.message);
  expect(save.league.trades).toEqual(deals);
  expect(beginOffseason(save.league).inquiries).toEqual([]);
},30000);

it('keeps earlier manager trades and rejects corrupted partner and player records', () => {
  const signed = completeTrade(first,call,call.id);
  const old = { ...signed, schema:8, inquiries: undefined, trades: signed.trades!.map(({ club, ...t }) => {
    expect(club).toBe(signed.userTeam);
    return t;
  }) };
  const migrated = openSave(old);
  if (!migrated.ok) throw Error(migrated.message);
  expect(migrated.league.trades).toEqual(signed.trades);
  expect(openSave({ ...first, inquiries: [{ ...call, partner:first.userTeam }] }).ok).toBe(false);
  expect(openSave({ ...first, inquiries: [{ ...call, get:['fake'] }] }).ok).toBe(false);
});
