import { expect, it } from 'vitest';
import { newLeague, runAuction, playSeason, toAuction } from './dynasty-helpers.ts';
import { finishAuction } from '../shared/dynasty/league.ts';
import { openSave } from '../shared/dynasty/save.ts';
import { chooseClub, clubsFor, promote } from '../shared/dynasty/affiliate.ts';
import { academyBoard } from '../shared/dynasty/academy.ts';
import { YOUTH } from '../shared/dynasty/youth.ts';
import { tours, tour } from '../shared/dynasty/tours.ts';
import { overall } from '../shared/dynasty/lineup.ts';

const auction = newLeague();
const state = runAuction(auction, ['CSK']);
const start = finishAuction(auction, state);
const l = chooseClub(start, 0, 'Sydney Sixers');
const late = { ...l, circuitDay: { year: l.season, day: 389 } };

it.each(tours)('trains real youth in %s scorecards', (name) => {
  const index = tours.indexOf(name);
  const base = chooseClub(start, index, clubsFor(index)[0]!);
  const rows = academyBoard({ ...base, circuitDay: late.circuitDay });
  expect(rows).toHaveLength(5);
  for (const r of rows) {
    expect(YOUTH.find((p) => p.id === r.p.id)?.name).toBe(r.p.name);
    expect(r.p.age).toBeLessThan(25);
    expect(r.member.games).toBeGreaterThan(0);
    expect(r.growth).toBeGreaterThan(0);
    expect(r.ovr).toBeLessThanOrEqual(r.p.potential);
  }
});
it('supports multiple call-ups at their earned ratings and enforces squad rules', () => {
  let league = late as typeof l;
  for (let i = 0; i < 2; i++) {
    const row = academyBoard(league).find((r) => !r.issue)!;
    const id = row.p.id;
    expect(() =>
      promote({ ...league, teams: { ...league.teams, CSK: { ...league.teams.CSK!, purse: 0 } } }, id, 30),
    ).toThrow('Over budget');
    const before = league.teams.CSK!.purse;
    league = promote(league, id, 30);
    expect(league.teams.CSK!.purse).toBe(before - 30);
    expect(overall(league.players[id]!)).toBe(row.ovr);
    expect(league.players[id]?.circuitHistory?.[2027]?.[0]?.games).toBe(row.member.games);
    expect(() => promote(league, id, 30)).toThrow();
    expect(openSave(league)).toMatchObject({ ok: true });
  }
  expect(academyBoard(league)).toHaveLength(3);
});
it('keeps prospects and ratings through the auction and reload', () => {
  const end = playSeason(l);
  const next = toAuction(end);
  const reopened = openSave(JSON.parse(JSON.stringify(next)));
  expect(reopened).toMatchObject({ ok: true });
  if (!reopened.ok) return;
  for (const row of academyBoard(end)) {
    expect(next.auction!.setup.order.some((p) => p.playerId === row.p.id)).toBe(false);
    const retained = academyBoard(reopened.league).find((r) => r.p.id === row.p.id)!;
    expect(retained.ovr).toBe(row.ovr);
    expect(retained.p.age).toBe(row.p.age + 1);
  }
}, 60000);
it('queues or cancels an opening day promotion without changing the auction', () => {
  const selected = chooseClub(auction, 0, 'Sydney Sixers');
  const id = academyBoard(selected)[0]!.p.id;
  const queued = promote(selected, id, 30);
  expect(queued.auction).toBe(selected.auction);
  expect(academyBoard(promote(queued, id, 30))[0]?.queued).toBe(false);
  const signed = finishAuction(queued, state);
  expect(signed.players[id]?.contract?.teamId).toBe('CSK');
  expect(tour(0, l.seed, l.season, 1, signed.affiliate).roster.find((r) => r.id === id)?.games).toBe(0);
});
it('upgrades old saves without replaying completed games', () => {
  const old = { ...late, affiliate: { ...l.affiliate!, academy: undefined } };
  const upgraded = openSave(old);
  expect(upgraded.ok).toBe(true);
  if (upgraded.ok) expect(academyBoard(upgraded.league).map((r) => r.member.games)).toEqual([0, 0, 0, 0, 0]);
});

it('blocks excess overseas signings and full squads', () => {
  const full = { ...l, rules: { ...l.rules, squad: { ...l.rules.squad, max: 0 } } };
  expect(() => promote(full, academyBoard(l)[0]!.p.id, 30)).toThrow('Squad full');
  const capped = { ...l, rules: { ...l.rules, squad: { ...l.rules.squad, maxOverseas: 0 } } };
  const overseas = academyBoard(capped).find(r => r.p.overseas)!;
  expect(() => promote(capped, overseas.p.id, 30)).toThrow('Overseas limit');
});
