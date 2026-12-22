import { it, expect } from 'vitest';
import { newLeague, runAuction } from './dynasty-helpers.ts';
import {
  chooseClub,
  advanceCircuit,
  affiliateProgress,
  retainLocal,
  promotionBoard,
} from '../shared/dynasty/affiliate.ts';
import { playMatch, finishAuction } from '../shared/dynasty/league.ts';
import { states } from '../shared/dynasty/states.ts';
import { internationalSeason, calendar, nation } from '../shared/dynasty/international.ts';
import { openSave } from '../shared/dynasty/save.ts';
import { configure } from '../shared/dynasty/office.ts';
import { archiveCircuits, pastTour, tour } from '../shared/dynasty/tours.ts';
import { interruptedPar, type LiveBall } from '../shared/dynasty/match.ts';
import { elapsedIndex } from '../shared/dynasty/playback.ts';
import { commercial } from '../shared/dynasty/business.ts';
import { ledger } from '../shared/dynasty/ledger.ts';
const init = newLeague();
const start = finishAuction(init, runAuction(init, ['CSK']));
const l = chooseClub(start, 0, 'Sydney Sixers');
it('resumes mid-loan with or without a user affiliate', () => {
  for (const source of [l, configure(start, [])]) {
    let n = source;
    for (let i = 0; i < 6; i++) n = playMatch(n);
    const opened = openSave(JSON.parse(JSON.stringify(n)));
    if (!opened.ok) throw Error(opened.message);
    expect((opened.league.affiliate?.rivals ?? opened.league.placements)?.length).toBeGreaterThan(0);
  }
});
it('advances overseas dates without playing IPL matches and records local terms', () => {
  const moved = advanceCircuit(l, 14);
  expect(affiliateProgress(moved)).toBeGreaterThan(0);
  expect(moved.fixtures).toBe(l.fixtures);
  const id = promotionBoard(l)[0]!.member.id;
  expect(() => retainLocal(l, id, 1, 1)).toThrow(/counter/);
  expect(ledger(retainLocal(l, id, 1), l.season).some((r) => r[3] === 'Terms')).toBe(true);
});
it('uses funded auctions and a stable archive of individual overseas scorecards', () => {
  const t = tour(0, l.seed, 2029);
  expect(t.auction.length).toBeGreaterThan(t.table.length);
  for (const team of t.table) {
    const sold = t.auction.filter((q) => q.to === team.club);
    expect(sold.reduce((n, q) => n + q.fee, 0)).toBeLessThanOrEqual(65 * sold.length + 100);
  }
  const circuits = archiveCircuits(l);
  const history = [{ season: l.season, circuits } as (typeof l.history)[number]];
  const read = pastTour({ ...l, history, seed: 'changed' }, l.season, 0);
  expect(read.games[0]?.card).toEqual(tour(0, l.seed, l.season, 1, l.affiliate).games[0]?.card);
});
it('fielded eleven registered players per domestic side and credits each run', () => {
  const x = states(l.seed, l.season);
  const ids = x.teams.flatMap((t) => t.squad.map((p) => p.id));
  expect(new Set(ids).size).toBe(11 * x.teams.length);
  expect(x.teams.flatMap((t) => t.squad).reduce((n, p) => n + p.runs, 0)).toBe(
    x.fixtures.reduce((n, r) => n + Number(r[2]) + Number(r[3]), 0),
  );
});
it('records the same international final for both teams', () => {
  const final = Object.values(internationalSeason(l))
    .flatMap((p) => p.international?.at(-1)?.matches ?? [])
    .filter((m) => m.stage === 'Final');
  expect(final).toHaveLength(22);
  expect(new Set(final.map((m) => m.winner)).size).toBe(1);
  expect(final.reduce((n, x) => n + x.runs, 0)).toEqual(final[0]!.score! + final[0]!.against!);
});
it('accounts for wickets at rain stops and breaks on parallel broadcasts', () => {
  expect(interruptedPar(180, 10, 5)).toBeGreaterThan(interruptedPar(180, 10, 0));
  const ball = { innings: 1, balls: 1 } as LiveBall;
  expect(elapsedIndex([ball, ball], 2, [ball, { ...ball, wicket: true }])).toBe(1);
});
it('prices home attendance against capacity and demand', () => {
  let n = l;
  while (!n.fixtures.some((f) => f.home === n.userTeam && f.result)) n = playMatch(n);
  expect(commercial({ ...n, ticket: 600 }, n.userTeam).attendance).toBeGreaterThan(
    commercial({ ...n, ticket: 1800 }, n.userTeam).attendance,
  );
});

it('shows the same bilateral dates and opponents as the simulated series', () => {
  const matches = Object.values(internationalSeason(l))
    .filter((p) => nation(p) === 'India')
    .flatMap((p) => p.international?.at(-1)?.matches ?? [])
    .filter((m) => m.stage === 'Bilateral');
  const scheduled = calendar(l, 'India').filter((m) => m.event === 'Bilateral');
  expect(scheduled.length).toBeGreaterThan(0);
  for (const f of scheduled)
    expect(matches.filter((m) => m.date === f.date && m.opponent === f.opponent)).toHaveLength(11);
  expect(matches.length).toBe(scheduled.length * 11);
});
