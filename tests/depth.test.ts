import { matchWindow } from '../shared/dynasty/affiliate.ts';
import { expect, it } from 'vitest';
import { newLeague, runAuction } from './dynasty-helpers.ts';
import { finishAuction, playMatch } from '../shared/dynasty/league.ts';
import { chooseClub, partners, promotionBoard, promote, loan, recall } from '../shared/dynasty/affiliate.ts';
const opening = newLeague();
const base = finishAuction(opening, runAuction(opening, ['CSK']));
const l = chooseClub(base, 0, 'Sydney Sixers');
const youth = Object.values(l.players).find((p) => p.contract?.teamId === l.userTeam && p.age <= 23)!;
import { negotiate } from '../shared/dynasty/affiliate.ts';
it('5 · Negotiate exclusive affiliate contracts and settle rival offers after the matching deadline', () => {
  const r = promotionBoard(l).find((x) => !x.issue && x.salary > 5)!;
  expect(r.exclusive).toBe(true);
  const n = negotiate(l, r.member.id, 5);
  expect(n.rights![r.member.id]!.ask).toBeLessThanOrEqual(r.salary);
  const price = n.rights![r.member.id]!.ask;
  expect(promote(n, r.member.id, price).players[r.p!.id]!.contract!.salary).toBe(price);
  expect(() => negotiate(l, r.member.id, -1)).toThrow();
});

import { accounts, retainLocal } from '../shared/dynasty/affiliate.ts';
it('1 · Separate affiliate accounts and negotiate multi-year squad renewals', () => {
  const id = promotionBoard(l)[0]!.member.id;
  const n = retainLocal(l, id, 2);
  expect(accounts(n).cash).toBeLessThan(accounts(l).cash);
  expect(() => retainLocal(n, id, 2)).toThrow();
});

import { coaching } from '../shared/dynasty/affiliate.ts';
it('2 · Set loan objectives and apply role-specific development from match evidence', () => {
  expect(coaching('Death', 4, 50, 3).met).toBe(false);
  expect(coaching('Open', 4, 80, 0)).toMatchObject({ met: true, skill: 'powerplay' });
});

it('3 · Negotiate minimum starts with declining guarantees and compensation on early recall', () => {
  const n = loan(l, youth.id, 'Open', false, 3);
  const r = recall(n, youth.id);
  expect(r.career.budget).toBe(l.career.budget - 30);
  expect(r.players[youth.id]!.profile.confidence).toBeLessThan(youth.profile.confidence);
});

import { localScout } from '../shared/dynasty/affiliate.ts';
it('4 · Scout the entire affiliate squad with appearance-based uncertainty and scouting investment', () => {
  const m = promotionBoard(l)[0]!.member;
  expect(localScout({ ...l, affiliate: { ...l.affiliate!, upgrades: { Scouting: 3 } } }, m).error).toBeLessThan(
    localScout(l, m).error,
  );
});

it('6 · Run rival placements, injury recalls, youth investment and partner signings', () => {
  let n = l;
  for (let i = 0; i < 6; i++) n = playMatch(n);
  expect(partners(n)).toHaveLength(Object.keys(n.teams).length - 1);
  expect(n.affiliate!.rivals!.length).toBeGreaterThan(0);
  for (const r of n.affiliate!.rivals!) expect(n.players[r.id]!.onLoan).toBe(true);
});

import { specialist } from '../shared/dynasty/affiliate.ts';
it('7 · Hire real affiliate specialists and fund ongoing treatment and operations', () => {
  const n = specialist(l, 'Physio', 'Zaheer Khan');
  expect(accounts(n).costs).toBe(45);
  expect(() => specialist(n, 'Coach', 'Zaheer Khan')).toThrow();
});

import { tour } from '../shared/dynasty/tours.ts';
it('8 · Auction expiring squad places and recruit real overseas replacements from the player register', () => {
  const t = tour(0, l.seed, 2029);
  expect(t.transfers.some((q) => q.fee! > 0)).toBe(true);
  expect(new Set(t.roster.map((p) => p.id)).size).toBe(t.roster.length);
});

import { reportMonths } from '../shared/dynasty/affiliate.ts';
it('9 · Generate dated manager reviews at actual month boundaries with loan performance summaries', () => {
  expect(reportMonths(l)).toHaveLength(0);
  const end = { ...l, fixtures: l.fixtures.map((f) => ({ ...f, result: {} as NonNullable<typeof f.result> })) };
  expect(reportMonths(end)[0]?.fraction).toBe(1);
});

it('10 · Date each overseas fixture and advance competitions on separate seasonal windows', () => {
  expect(tour(0, l.seed, 2027, 0.4).champion).toBeTruthy();
  expect(tour(2, l.seed, 2027, 0.4).games.every((g) => !g.winner)).toBe(true);
  expect(tour(2, l.seed, 2027).games[0]!.date).toMatch(/^2027-/);
});

it('settles an unmatched rival bid and lets the owner match the same binding price', () => {
  function round(n: typeof l, r: number) {
    return {
      ...n,
      fixtures: n.fixtures.map((f) =>
        f.round <= r ? { ...f, result: { winner: f.home } as NonNullable<typeof f.result> } : f,
      ),
    };
  }
  const teams = Object.fromEntries(Object.entries(l.teams).map(([id, t]) => [id, { ...t, purse: 3000 }]));
  const players = Object.fromEntries(
    Object.entries(l.players).map(([id, p]) => [
      id,
      p.contract && p.contract.teamId !== l.userTeam ? { ...p, contract: null } : p,
    ]),
  );
  const offered = matchWindow(round({ ...l, players, teams }, 3));
  const row = promotionBoard(offered).find((r) => r.rival)!;
  expect(row.deadline).toBe(5);
  const other = promotionBoard(offered).find((p) => !p.rival && !p.issue)!;
  const alternative = promote(offered, other.member.id, other.salary);
  expect(matchWindow(round(alternative, 5)).players[row.p!.id]!.contract?.teamId).toBe(row.rival);
  expect(promote(offered, row.member.id, row.salary).players[row.p!.id]!.contract?.teamId).toBe(l.userTeam);
  expect(matchWindow(round(offered, 5)).players[row.p!.id]!.contract?.teamId).toBe(row.rival);
});

import { internationalSeason, calendar, eligibleNation, selectNation } from '../shared/dynasty/international.ts';
it('15 · Manage national selection, role competition and a dated international series calendar', () => {
  const id = eligibleNation(l, 'India').find((p) => p.age < 30)!.id;
  expect(selectNation(l, 'India', [id], id).national?.captain).toBe(id);
  expect(selectNation(l, 'India', [id, id], id)).toBe(l);
  expect(calendar(l, 'India')).toHaveLength(15);
  const line = internationalSeason(selectNation(l, 'India', [id], id))[id]!.international!.at(-1)!;
  expect(line.captain).toBe(true);
  expect(line.matches?.reduce((n, m) => n + m.runs, 0)).toBe(line.runs);
});

import { motivationEffects } from '../shared/dynasty/morale.ts';
it('17 · Apply motivations to contract discounts, development discipline and retirement', () => {
  const x = motivationEffects(youth);
  expect(motivationEffects({ ...youth })).toEqual(x);
  expect(Math.abs(x.premium)).toBeLessThan(0.1);
});

import { trajectory } from '../shared/dynasty/potential.ts';
it('19 · Overlay age trajectories against role peers and identify historical comparables', () => {
  expect(trajectory(l, youth)).toEqual([]);
  const p = { ...youth, progress: [{ season: l.season, to: 70 } as (typeof youth.progress)[number]] };
  const peer = {
    ...p,
    ...Object.values(l.players).find((q) => q.id !== p.id && q.role === p.role)!,
    age: p.age,
    progress: p.progress,
  };
  expect(trajectory({ ...l, players: { ...l.players, [peer.id]: peer } }, p)[0]?.percentile).toBe(100);
});

import { states } from '../shared/dynasty/states.ts';
it('20 · Simulate state selection, round robin fixtures, standings and domestic scouting form', () => {
  const x = states(l.seed, l.season);
  expect(x.teams.reduce((n, t) => n + t.wins, 0)).toBe(x.fixtures.length);
  expect(x.teams.every((t) => t.squad.length <= 11 && t.games === x.teams.length - 1)).toBe(true);
});

import { ledger } from '../shared/dynasty/ledger.ts';
it('21 · Combine dated staff, loan, contract, trade and rights events into one sortable ledger', () => {
  const n = recall(loan(l, youth.id), youth.id);
  expect(
    ledger(n, l.season)
      .filter((r) => r[1] === 'Affiliate')
      .map((r) => r[3]),
  ).toEqual(['loan', 'Recall']);
});

it('settles all three legs and records the retained share and title contingency once', () => {
  const club = finishAuction(opening, runAuction(opening));
  const routes = {
    'ipl27-retained-anshulkamboj': 'DC',
    'ipl27-retained-ashutoshsharma': 'MI',
    'ipl27-retained-namandhir': 'CSK',
  };
  const result = packages(club, routes, 30, 'title', 25);
  for (const [id, to] of Object.entries(routes)) expect(result.players[id]?.contract?.teamId).toBe(to);
  expect(result.trades?.map((t) => t.bonus)).toEqual([0, 0, 30]);
  expect(result.trades?.[0]?.share).toBe(25);
  expect(result.career.budget).toBeLessThan(club.career.budget);
});
import { packages } from '../shared/dynasty/trades.ts';
it('22 · Validate and settle simultaneous player packages across three or more clubs with contingent fees', () => {
  expect(() => packages(l, {}, 0, 'title', 0)).toThrow();
  expect(() => packages(l, { [youth.id]: 'DC' }, 400, 'title', 0)).toThrow();
});

import { availability } from '../shared/dynasty/trades.ts';
it('24 · Protect franchise cores and publish changing AI trade blocks from roster needs', () => {
  expect(availability(l, { ...youth, onLoan: true })).toBe('Unavailable');
  expect(availability(l, { ...youth, age: 26, bat: 96, bowl: 96 })).toBe('Protected');
});

import { brokenPromise } from '../shared/dynasty/management.ts';
it('26 · Enforce appearance promises, release options and compensation on signed contracts', () => {
  const p = { ...youth, promise: { year: l.season, club: l.userTeam, games: 8, release: true } };
  expect(brokenPromise(p, l.season)).toBe(true);
  expect(brokenPromise(p, l.season + 1)).toBe(false);
});

import { interview } from '../shared/dynasty/jobs.ts';
it('27 · Interview with competing boards and bargain for GM tenure, compensation and mandates', () => {
  expect(interview(10, 10, 40, 'Develop a young core', 3).accepted).toBe(true);
  expect(interview(10, 10, 40, 'Return to the playoffs', 3).accepted).toBe(false);
});

import { commercial, commercialDeal } from '../shared/dynasty/business.ts';
it('29 · Negotiate sponsor incentives, expand capacity and compare club operating statements', () => {
  const n = commercialDeal(l, 120, 15);
  expect(commercial(n, l.userTeam).sponsor).toBe(120);
  expect(commercial(commercialDeal(n, 0, 0), l.userTeam).capacity).toBe(30000);
  expect(() => commercialDeal(n, 50, 0)).toThrow();
});

import { tiers } from '../shared/dynasty/commissioner.ts';
import { makeSchedule } from '../shared/dynasty/season.ts';
it('30 · Configure mid-career divisions, promotion, schedule legs and relegation', () => {
  const ids = Object.keys(l.teams);
  const n = tiers({ ...l, phase: 'offseason' }, ids.slice(0, 6), 2);
  const f = makeSchedule(ids, l.season, l.seed, n.rules);
  expect(f.length).toBe(42);
  expect(f.every((x) => ids.indexOf(x.home) < 6 === ids.indexOf(x.away) < 6)).toBe(true);
});

import { overPreference } from '../shared/dynasty/match.ts';
it('32 · Plan every over with backup bowlers and legal quota fallback', () => {
  expect(overPreference({ '1': [youth.id, ''] }, 1, youth.id)).toBe(500);
  expect(overPreference({ '2': ['', youth.id] }, 2, youth.id)).toBe(250);
});

import { fieldPlan } from '../shared/dynasty/match.ts';
it('33 · Appoint captains and set attacking, adaptive or boundary-saving fields', () => {
  const plan = (style: string) =>
    fieldPlan({ teamId: l.userTeam, xi: [youth], skipper: { id: youth.id, style } }, 0.5, false);
  expect(plan('Attack')).toBe(1);
  expect(plan('Contain')).toBe(-1);
});

import { chemistry } from '../shared/dynasty/chemistry.ts';
it('36 · Build partnership trust from prior stands, selection disputes and tactical familiarity', () => {
  expect(
    chemistry(l, l.userTeam, [
      { ...youth, promise: { broken: true, club: l.userTeam, year: l.season, release: false, games: 8 } },
    ]).disputes,
  ).toBe(1);
});

import { standardPar } from '../shared/dynasty/match.ts';
import { standings } from '../shared/dynasty/season.ts';
it('34 · Use published D/L Standard resources, split abandoned points and move knockout reserve dates', () => {
  expect(standardPar(180, 10)).toBe(102);
  expect(standardPar(180, 15)).toBe(143);
  const f = playMatch(l).fixtures[0]!;
  const result = { ...f.result!, winner: 'NR' };
  expect(standings([f.home, f.away], [{ ...f, result }], l.rules).map((t) => t.points)).toEqual([1, 1]);
});

import { liveTable } from '../shared/dynasty/playback.ts';
it('38 · Synchronize matchday feeds and recalculate provisional playoff places without revealing future results', () => {
  const f = playMatch(l).fixtures[0]!,
    games = [{ id: f.id, feed: [{} as import('../shared/dynasty/match.ts').LiveBall], result: f.result! }];
  expect(liveTable(l, games, 0).every((t) => !t.played)).toBe(true);
  expect(liveTable(l, games, 1).filter((t) => t.played)).toHaveLength(2);
});

it('42 · Preserve IPL innings and reconstruct circuit scorecards with career batting and bowling tables', () => {
  const x = tour(0, l.seed, l.season);
  for (const p of x.roster)
    expect(
      x.games
        .flatMap((g) => g.card ?? [])
        .filter((r) => r.id === p.id)
        .reduce((n, r) => n + r.runs, 0),
    ).toBe(p.runs);
});

import { newsroom } from '../shared/dynasty/news.ts';
it('44 · Follow rival negotiations, changing ownership and contract disputes in the news feed', () => {
  const row = promotionBoard(l).find((x) => !x.issue && x.salary > 5)!;
  expect(newsroom(negotiate(l, row.member.id, 5)).some((x) => x.tag === 'Transfer watch')).toBe(true);
});

import { jersey } from '../shared/dynasty/jerseys.ts';
it('45 · Assign squad numbers and permanently retire club jerseys with ceremony history', () => {
  const n = jersey(l, youth.id, 23);
  const q = Object.values(l.players).find((p) => p.id !== youth.id && p.contract?.teamId === l.userTeam)!;
  expect(() => jersey(n, q.id, 23)).toThrow();
  expect(() => jersey(l, youth.id, 10, true)).toThrow();
});

import { milestones } from '../shared/dynasty/milestones.ts';
it('46 · Track youngest champions and twelve cumulative management milestones', () => {
  expect(milestones(l).rows).toHaveLength(12);
  expect(milestones(l).youngest).toHaveLength(0);
});

import { worldForm } from '../shared/dynasty/global.ts';
it('47 · Combine three seasons across circuits and adjust rankings for opposition strength', () => {
  const rows = worldForm(playMatch(l));
  expect(rows.length).toBeGreaterThan(0);
  expect(rows.every((p, i) => !i || p.score <= rows[i - 1]!.score)).toBe(true);
});
