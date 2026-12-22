import { describe, expect, it } from 'vitest';
import { createAuction, pause, placeBid, nextBid, settle, unpause, upgradeAuctionState } from '../shared/engine.ts';
import { playInstantly } from '../shared/runner.ts';
import { TEAM_IDS } from '../shared/data.ts';
import { INDIAN_ADDITIONS, NEWCOMERS, YOUTH } from '../shared/dynasty/newcomers.ts';
import { autoPick, lineupProblems, overall } from '../shared/dynasty/lineup.ts';
import {
  beginOffseason, createLeague, finishAuction, lineupFor, lockDecisions, nextFixture, playMatch, purseEffect, setDecisions, setLineup, simulate, suggestDecisions, table,
} from '../shared/dynasty/league.ts';
import { bowlingPlan, simulateMatch } from '../shared/dynasty/match.ts';
import { explainSale, ownerValuation, squadOf } from '../shared/dynasty/owners.ts';
import { DEFAULT_RULES, capFor, isMegaSeason, rulesProblems } from '../shared/dynasty/rules.ts';
import { MIGRATIONS, makeExport, openLiveAuction, openSave, readExport } from '../shared/dynasty/save.ts';
import { makeSchedule, netRunRate, nextPlayoff, standings } from '../shared/dynasty/season.ts';
import { SOURCE, openingPlayers } from '../shared/dynasty/source.ts';
import type { Fixture, Innings, League } from '../shared/dynasty/types.ts';
import { leagueProblems, newLeague, openAuction, playSeason, playTo, runAuction, toAuction, lockAndDraft } from './dynasty-helpers.ts';

const reload = (l: League): League => { const r = openSave(JSON.parse(JSON.stringify(l))); if (!r.ok) throw new Error(r.message); return r.league; };
const season27 = (l = newLeague()) => finishAuction(l, runAuction(l));

describe('2027 opening state', () => {
  const l = newLeague();
  it('loads 10 teams, 181 retained and 296 pool players at the supplied purses', () => {
    const kept = Object.values(l.players).filter((p) => p.contract);
    expect(Object.keys(l.teams)).toHaveLength(10);
    expect(kept).toHaveLength(181);
    expect(l.auction!.setup.order).toHaveLength(296);
    for (const t of SOURCE.teams) expect(l.teams[t.id]!.purse).toBe(t.remainingPurseLakh);
    expect(leagueProblems(l)).toEqual([]);
  });
  it('has no invented players and no winning bids', () => {
    expect(Object.values(l.players).some((p) => p.origin === 'prospect')).toBe(false);
    expect(l.transactions.every((t) => t.type === 'opening')).toBe(true);
    expect(Object.values(l.players).filter((p) => p.origin !== 'retained-2027').every((p) => p.contract === null)).toBe(true);
  });
  it('keeps sourced facts apart from game ratings, and gives the same start every time', () => {
    const again = openingPlayers();
    expect(again).toEqual(openingPlayers());
    expect(again.filter((p) => p.ratingBasis === 'role-based').length).toBeGreaterThan(100);
    for (const t of SOURCE.teams) for (const p of t.retainedPlayers) expect(l.players[p.id]).toMatchObject({ name: p.name, sourcedRole: p.role, overseas: p.overseas });
  });
  it('calls the best players first, in rating tiers', () => {
    const r = l.auction!.setup.order.map((o) => overall(l.players[o.playerId]!));
    expect(r).toEqual([...r].sort((a, b) => b - a));
    expect(l.auction!.setNames[l.auction!.setup.order[0]!.setId]).toBe('Marquee: rated 80 and over');
    expect(Object.keys(l.auction!.setNames).some((id) => id === 'ACC' || id === 'LATE')).toBe(false);
  });
  it('holds back money for the minimum squad when bidding', () => {
    const s = openAuction(l);
    const tight = { ...s, teams: { ...s.teams, DC: { ...s.teams.DC!, purse: s.lot!.basePrice + 29, squadCount: 16 } } };
    const r = placeBid(tight, { teamId: 'DC', lotId: 'L1', amount: nextBid(s.lot!), requestId: 'x' }, 1);
    expect(r.outcome).toMatchObject({ ok: false, code: 'RESERVE' });
  });
});

describe('different bids, different dynasty', () => {
  it('changes starting squads and results when the user buys someone', () => {
    const l = newLeague('fork', 'DC');
    const sit = finishAuction(l, runAuction(l, ['DC']));
    // Buy the first player outright, then sit out.
    let s = openAuction(l);
    const v = ownerValuation(l);
    for (let i = 0; s.lot!.bids.at(-1)?.teamId !== 'DC'; i++) s = placeBid(s, { teamId: 'DC', lotId: s.lot!.id, amount: nextBid(s.lot!), requestId: `u${i}` }, 1).state;
    const won = s.lot!.playerId;
    s = settle(s, s.lot!.deadline);
    s = playInstantly(s, TEAM_IDS.filter((t) => t !== 'DC'), () => false, s.lot!.deadline, (x, t) => v(x, t).limit);
    const buy = finishAuction(l, s);
    const ids = (x: League) => squadOf(x, 'DC').map((p) => p.id).sort();
    expect(ids(buy)).toContain(won);
    expect(ids(sit)).not.toEqual(ids(buy));
    const a = playSeason(sit), b = playSeason(buy);
    expect(a.history[0]!.table).not.toEqual(b.history[0]!.table);
  });
  it('uses the exact rosters in every fixture', () => {
    let l = season27();
    while (l.phase !== 'recap') {
      // A deal after this fixture may already have changed the next match's squads.
      const before = l, fixture = nextFixture(l)!;
      l = playMatch(l);
      const innings = l.fixtures.find(f => f.id === fixture.id)!.result!.innings;
      for (const [i, o] of [[0, 1], [1, 0]] as const) {
        const bat = innings[i], bowl = innings[o];
        expect(bat.bat.every(x => before.players[x.id]!.contract?.teamId === bat.teamId)).toBe(true);
        expect(bat.bowl.every(x => before.players[x.id]!.contract?.teamId === bowl.teamId)).toBe(true);
      }
    }
    expect(l.fixtures).toHaveLength(74);
  });
});

describe('lineups', () => {
  const l = season27();
  const squad = squadOf(l, 'CSK'), r = l.rules;
  it('auto pick is lawful for every team on every date of the season', () => {
    for (const t of TEAM_IDS) for (const date of [l.fixtures[0]!.date, l.fixtures[69]!.date]) {
      const xi = autoPick(squadOf(l, t), r, date)!;
      expect(lineupProblems(xi, squadOf(l, t), r, date)).toEqual([]);
    }
  });
  it('names each broken rule', () => {
    const xi = lineupFor(l, 'CSK', null).ids;
    const swap = (out: (id: string) => boolean, inn: string[]) => [...xi.filter((x) => !out(x)), ...inn];
    expect(lineupProblems(xi.slice(1), squad, r, null).join()).toMatch(/Pick 11/);
    expect(lineupProblems([...xi.slice(1), xi[1]!], squad, r, null).join()).toMatch(/twice/);
    const all = Object.values(l.players);
    const five = [...all.filter((p) => p.overseas && p.role === 'AR').slice(0, 5), ...all.filter((p) => !p.overseas && p.role === 'WK').slice(0, 6)];
    expect(lineupProblems(five.map((p) => p.id), all, r, null).join()).toMatch(/5 overseas players/);
    const bats = [...all.filter((p) => !p.overseas && p.role === 'BAT').slice(0, 11)];
    expect(lineupProblems(bats.map((p) => p.id), all, r, null).join()).toMatch(/wicketkeeper.*bowling options/);
    expect(lineupProblems(swap((id) => id === xi[0], ['ipl27-retained-viratkohli']), squad, r, null).join()).toMatch(/no longer in the squad/);
  });
  it('respects the availability dates in the file', () => {
    const p = l.players['ipl27-lot-002']!;
    expect(p.availableAfter).toBe('2027-05-07');
    expect(lineupProblems([p.id], [p], r, '2027-05-07').join()).toMatch(/not available/);
    expect(lineupProblems([p.id], [p], r, '2027-05-08').join()).not.toMatch(/not available/);
  });
  it('uses the saved XI and refuses an unlawful one', () => {
    const auto = lineupFor(l, 'CSK', null).ids;
    const mine = setLineup(l, [...auto].reverse());
    expect(() => setLineup(l, auto.slice(1))).toThrow(/Pick 11/);
    let n = mine;
    for (const x of simulate(mine, 'match')) n = x;
    const m = n.fixtures.find((f) => f.result && (f.home === 'CSK' || f.away === 'CSK'))!.result!;
    // The saved order is kept. An Impact Player batter can slot in, and the player he replaced no longer bats.
    const rev = [...auto].reverse(), swap = m.impact?.find((x) => x.teamId === 'CSK');
    const order = m.innings.find((i) => i.teamId === 'CSK')!.bat.map((b) => b.id).filter((id) => id !== swap?.in);
    expect(order).toEqual(rev.filter((id) => id !== swap?.out).slice(0, order.length));
  });
});

describe('match engine', () => {
  const l = season27();
  const side = (t: string) => ({ teamId: t, xi: lineupFor(l, t, null).ids.map((id) => l.players[id]!) });
  const games = Array.from({ length: 300 }, (_, i) => simulateMatch({ seed: `m${i}`, home: side(TEAM_IDS[i % 10]!), away: side(TEAM_IDS[(i + 1 + (i % 8)) % 10]!), venue: TEAM_IDS[i % 10]!, neutral: false, rules: l.rules }));
  it('produces scorecards that add up, within the laws', () => {
    for (const m of games) {
      for (const i of m.innings) {
        expect(i.bat.reduce((s, b) => s + b.r, 0) + i.extras).toBe(i.runs);
        expect(i.bowl.reduce((s, b) => s + b.r, 0)).toBe(i.runs);
        expect(i.bowl.reduce((s, b) => s + b.b, 0)).toBe(i.balls);
        expect(i.bat.reduce((s, b) => s + b.b, 0)).toBe(i.balls);
        expect(i.phases.reduce((s, p) => s + p.runs, 0)).toBe(i.runs);
        expect(i.bat.filter((b) => b.how).length).toBe(i.wkts);
        expect(i.bat.filter((b) => b.how && b.by).length).toBe(i.bowl.reduce((s, b) => s + b.w, 0));
        expect(Math.max(...i.bowl.map((b) => b.b))).toBeLessThanOrEqual(24);
        expect(i.balls === 120 || i.wkts === 10 || i === m.innings[1]).toBe(true);
      }
      const [a, b] = m.innings;
      if (b.runs > a.runs) { expect(m.winner).toBe(b.teamId); expect(b.runs - a.runs).toBeLessThanOrEqual(6); }
      else if (a.runs > b.runs) { expect(m.winner).toBe(a.teamId); expect(b.balls === 120 || b.wkts === 10).toBe(true); }
      else expect(m.superOver).not.toBeNull();
    }
  });
  it('settles ties with a super over', () => {
    let tie;
    for (let i = 0; !tie; i++) { const m = simulateMatch({ seed: `tie${i}`, home: side('MI'), away: side('RR'), venue: 'MI', neutral: false, rules: l.rules }); if (m.innings[0].runs === m.innings[1].runs) tie = m; }
    expect(tie.superOver).not.toBeNull();
    expect(tie.margin).toMatch(/super over/);
  });
  it('looks like T20 cricket', () => {
    const first = games.map((m) => m.innings[0].runs), mean = first.reduce((a, b) => a + b, 0) / first.length;
    expect(mean).toBeGreaterThan(155); expect(mean).toBeLessThan(190);
    const chases = games.filter((m) => m.winner === m.innings[1].teamId).length / games.length;
    expect(chases).toBeGreaterThan(0.4); expect(chases).toBeLessThan(0.62);
  });
  it('rewards better players', () => {
    // Isolate true skill. The displayed ratings are unchanged.
    const boost = (n: number) => ({ teamId: 'MI', xi: side('MI').xi.map((p) => {
      const profile = p.profile;
      const talent = { bat: profile.talent.bat + n, bowl: profile.talent.bowl + n };
      return { ...p, profile: { ...profile, talent } };
    }) });
    const wins = (n: number) => Array.from({ length: 200 }, (_, i) => simulateMatch({ seed: `b${i}`, home: boost(n), away: side('RR'), venue: 'MI', neutral: true, rules: l.rules })).filter((m) => m.winner === 'MI').length;
    expect(wins(8)).toBeGreaterThan(wins(0) + 20);
  });
  it('never lets a bowler bowl twice in a row or past the cap', () => {
    for (const t of TEAM_IDS) for (const spin of [-3, 0, 4]) {
      const plan = bowlingPlan(side(t).xi, l.rules, spin).map((p) => p.id);
      expect(plan).toHaveLength(20);
      plan.forEach((id, i) => { if (i) expect(id).not.toBe(plan[i - 1]); });
      for (const id of new Set(plan)) expect(plan.filter((x) => x === id).length).toBeLessThanOrEqual(4);
    }
  });
});

describe('season', () => {
  it('gives every team 14 matches, seven home and seven away, one a round', () => {
    for (const seed of ['a', 'b', 'c']) for (const year of [2027, 2030]) {
      const fx = makeSchedule(TEAM_IDS, year, seed, DEFAULT_RULES);
      expect(fx).toHaveLength(70);
      for (const t of TEAM_IDS) {
        expect(fx.filter((f) => f.home === t)).toHaveLength(7);
        expect(fx.filter((f) => f.away === t)).toHaveLength(7);
      }
      for (let r = 1; r <= 14; r++) expect(new Set(fx.filter((f) => f.round === r).flatMap((f) => [f.home, f.away])).size).toBe(10);
      expect(fx.map((f) => f.date)).toEqual([...fx.map((f) => f.date)].sort());
    }
  });
  const inn = (teamId: string, runs: number, wkts: number, balls: number): Innings => ({ teamId, runs, wkts, balls, extras: 0, phases: [], bat: [], bowl: [] });
  const game = (id: string, a: Innings, b: Innings, winner: string): Fixture => ({ id, stage: 'league', round: 1, date: '2027-03-20', home: a.teamId, away: b.teamId, result: { innings: [a, b], winner, margin: '', superOver: null, best: '', conditions: '' } });
  it('charges a side bowled out its full 20 overs in net run rate', () => {
    const rows = standings(TEAM_IDS, [game('1', inn('CSK', 180, 5, 120), inn('MI', 90, 10, 72), 'CSK')], DEFAULT_RULES);
    const mi = rows.find((r) => r.teamId === 'MI')!, csk = rows.find((r) => r.teamId === 'CSK')!;
    expect(mi.ballsFor).toBe(120);
    expect(mi.nrr).toBeCloseTo(90 / 20 - 180 / 20, 9);
    expect(csk.nrr).toBeCloseTo(4.5, 9);
    // A successful chase counts only the balls it took.
    const chase = standings(TEAM_IDS, [game('2', inn('RR', 150, 7, 120), inn('GT', 151, 2, 90), 'GT')], DEFAULT_RULES).find((r) => r.teamId === 'GT')!;
    expect(chase.nrr).toBeCloseTo(netRunRate(151, 90, 150, 120), 9);
    expect(chase.nrr).toBeCloseTo(151 / 15 - 150 / 20, 9);
  });
  it('breaks ties by net run rate, then head to head, then a fixed order', () => {
    const g = (id: string, w: string, x: string, runs = 160) => game(id, inn(w, runs, 5, 120), inn(x, 150, 5, 120), w);
    const byNrr = standings(TEAM_IDS, [g('1', 'RR', 'GT', 200), g('2', 'DC', 'MI')], DEFAULT_RULES);
    expect(byNrr.slice(0, 2).map((r) => r.teamId)).toEqual(['RR', 'DC']);
    // SRH and CSK finish level on points, wins and run rate; SRH won their meeting.
    const level = standings(TEAM_IDS, [g('1', 'SRH', 'CSK'), g('2', 'CSK', 'GT'), g('3', 'GT', 'SRH')], DEFAULT_RULES).slice(0, 3);
    expect(new Set(level.map((r) => r.nrr.toFixed(6))).size).toBe(1);
    const two = standings(TEAM_IDS, [g('1', 'SRH', 'CSK'), g('2', 'CSK', 'GT'), g('3', 'MI', 'SRH')], DEFAULT_RULES).filter((r) => r.teamId === 'SRH' || r.teamId === 'CSK');
    expect(two.map((r) => r.teamId)).toEqual(['SRH', 'CSK']);
    expect(standings(TEAM_IDS, [], DEFAULT_RULES).map((r) => r.teamId)).toEqual([...TEAM_IDS].sort());
  });
  it('seeds the playoffs 1v2, 3v4, loser v winner, then the final', () => {
    const end = playSeason(season27());
    const top = end.history[0]!.table.map((r) => r.teamId);
    const [q1, el, q2, fin] = end.fixtures.slice(70);
    const win = (f: Fixture) => f.result!.winner, lose = (f: Fixture) => (win(f) === f.home ? f.away : f.home);
    expect([q1!.home, q1!.away]).toEqual([top[0], top[1]]);
    expect([el!.home, el!.away]).toEqual([top[2], top[3]]);
    expect([q2!.home, q2!.away]).toEqual([lose(q1!), win(el!)]);
    expect([fin!.home, fin!.away]).toEqual([win(q1!), win(q2!)]);
    expect(end.history[0]!.champion).toBe(win(fin!));
    expect(nextPlayoff(end.history[0]!.table, end.fixtures, 2027, end.rules)).toBeNull();
  });
  it('stops where it should', () => {
    let l = season27(newLeague('stops', 'KKR'));
    const run = (m: 'match' | 'week' | 'playoffs') => { const g = simulate(l, m); for (;;) { const s = g.next(); if (s.done) return s.value; l = s.value; } };
    run('match');
    expect(l.fixtures.filter((f) => f.result && (f.home === 'KKR' || f.away === 'KKR'))).toHaveLength(1);
    const from = nextFixture(l)!.date;
    run('week');
    const days = (Date.parse(nextFixture(l)!.date) - Date.parse(from)) / 864e5;
    expect(days).toBeGreaterThanOrEqual(7);
    const reasons: string[] = [];
    while (l.phase === 'season') reasons.push(run('playoffs'));
    expect(reasons.some((r) => /Halfway/.test(r))).toBe(true);
    expect(reasons.at(-1)).toMatch(/league stage is over/);
  });
});

describe('reproducible', () => {
  it('gives identical seasons however you step through them, with a reload between matches', () => {
    const start = season27(newLeague('same'));
    let a = start, b = start;
    while (a.phase !== 'recap') for (const n of simulate(a, 'playoffs')) a = n;
    while (b.phase !== 'recap') b = playMatch(reload(b));
    expect(b.history).toEqual(a.history);
    expect(b.fixtures).toEqual(a.fixtures);
    expect(b.players).toEqual(a.players);
  }, 20_000);
  it('gives the same dynasty from the same seed and choices, and another from a different seed', () => {
    const strip = (l: League) => ({ ...l, revision: 0 });
    const a = playTo(2028, newLeague('s1')), b = playTo(2028, newLeague('s1'));
    expect(strip(a)).toEqual(strip(b));
    expect(playTo(2027, newLeague('s2')).history).not.toEqual(playTo(2027, newLeague('s1')).history);
  }, 120_000);
  it('changing the XI changes results from that match on, not before', () => {
    let l = season27(newLeague('xi'));
    for (let i = 0; i < 20; i++) l = playMatch(l);
    const alt = setLineup(l, [...lineupFor(l, 'CSK', nextFixture(l)!.date).ids].reverse());
    const a = playSeason(l), b = playSeason(alt);
    expect(b.fixtures.slice(0, 20)).toEqual(a.fixtures.slice(0, 20));
    expect(b.fixtures).not.toEqual(a.fixtures);
  });
});

describe('live auction saves', () => {
  it('resumes the same lot and leading bid, and charges once', () => {
    const l = newLeague('live', 'DC');
    let s = openAuction(l);
    s = placeBid(s, { teamId: 'DC', lotId: 'L1', amount: nextBid(s.lot!), requestId: 'mine' }, 100).state;
    const saved = JSON.parse(JSON.stringify(pause(s, 4000)));
    let back = openLiveAuction(reload(l), saved)!;
    expect(back.lot).toEqual({ ...s.lot });
    expect(back.pausedRemaining).toBe(s.lot!.deadline - 4000);
    back = unpause(back, 9_000_000);
    // The same request arriving again after the reload is answered, not applied.
    expect(placeBid(back, { teamId: 'DC', lotId: 'L1', amount: s.lot!.bids[0]!.amount, requestId: 'mine' }, 9_000_001).duplicate).toBe(true);
    const done = settle(back, back.lot!.deadline);
    expect(done.teams.DC!.purse).toBe(l.teams.DC!.purse - s.lot!.bids[0]!.amount);
    expect(settle(done, done.lot!.deadline)).toBe(done);
  });
  it('finishes an auction once, and only its own', () => {
    const l = newLeague();
    const s = runAuction(l);
    const n = finishAuction(l, s);
    expect(() => finishAuction(n, s)).toThrow(/no auction/);
    expect(() => finishAuction(l, openAuction(l))).toThrow(/still running/);
    expect(() => finishAuction(l, { ...s, datasetId: 'other' })).toThrow(/different season/);
  });
  it('gives the same auction with or without a reload part-way', () => {
    const l = newLeague('half');
    const v = ownerValuation(l, () => []);
    const part = playInstantly(openAuction(l), TEAM_IDS, (x) => x.lot!.index === 40, 0, (x, t) => v(x, t).limit);
    const back = openLiveAuction(l, JSON.parse(JSON.stringify(pause(part, 10))))!;
    expect(runAuction(l, [], back).history).toEqual(runAuction(l).history);
  });
  it('rejects a live record whose money does not add up', () => {
    const l = newLeague();
    const s = runAuction(l);
    expect(openLiveAuction(l, { ...s, teams: { ...s.teams, MI: { ...s.teams.MI!, purse: s.teams.MI!.purse + 500 } } })).toBeNull();
    expect(openLiveAuction(newLeague('other-seed'), s)).toBeNull();
  });
});

describe('offseason', () => {
  const end27 = playSeason(season27(newLeague('off', 'MI')));
  const off = beginOffseason(end27);
  it('ages everyone exactly once', () => {
    for (const p of Object.values(end27.players)) expect(off.players[p.id]!.age).toBe(p.age + 1);
    expect(() => beginOffseason(off)).toThrow();
    expect(() => beginOffseason({ ...off, phase: 'recap', season: 2027 })).toThrow(/already aged/);
    const ready = lockDecisions(off);
    for (const p of Object.values(end27.players)) expect(ready.players[p.id]!.age).toBe(p.age + 1);
  });
  it('moves ratings modestly when the season closes, within the caps, and cools form in the offseason', () => {
    const cap = (from: number) => [...end27.rules.development.maxStepBy].sort((a, b) => b.from - a.from).find((x) => from >= x.from)!.step;
    for (const p of Object.values(end27.players)) {
      if (p.retired !== null) continue;
      const c = p.progress.find((x) => x.season === 2027)!;
      expect(c.from).toBe(p.ratings.find((x) => x[0] === 2027)![1]);
      expect(c.to).toBe(overall(p));
      // The overall can round one point past the batting or bowling cap.
      expect(Math.abs(c.to - c.from)).toBeLessThanOrEqual(cap(c.from) + 1);
      expect(p.bat).toBeLessThanOrEqual(95); expect(p.bowl).toBeLessThanOrEqual(95);
      const n = off.players[p.id]!;
      // The offseason only ages players and cools their form; ratings already moved.
      expect([n.bat, n.bowl]).toEqual([p.bat, p.bowl]);
      expect(Math.abs(n.form)).toBeLessThanOrEqual(Math.abs(p.form) * 0.25 + 0.01);
    }
    const change = (lo: number, hi: number) => { const x = Object.values(end27.players).filter((p) => p.retired === null && p.age + 1 >= lo && p.age + 1 <= hi); return x.reduce((s, p) => { const c = p.progress.at(-1)!; return s + c.to - c.from; }, 0) / x.length; };
    expect(change(17, 22)).toBeGreaterThan(0.5);
    expect(change(34, 45)).toBeLessThan(-0.6);
  });
  it('brings in real newcomers only, the same ones for the same seed', () => {
    const fresh = Object.values(off.players).filter((p) => p.joined === 2028);
    const real = new Map<string, { name: string; country: string; role: string; born: number }>([...NEWCOMERS.players, ...INDIAN_ADDITIONS.players,...YOUTH].map((p) => [p.id, p]));
    expect(fresh).toHaveLength(off.rules.newcomers.perSeason + off.rules.newcomers.indianPerSeason + 14);
    for (const p of fresh) expect(p).toMatchObject({ name: real.get(p.id)!.name, country: real.get(p.id)!.country, role: real.get(p.id)!.role, age: 2028 - real.get(p.id)!.born, origin: 'newcomer' });
    expect(Object.values(beginOffseason(end27).players).filter((p) => p.joined === 2028)).toEqual(fresh);
  });
  it('has no newcomer who is already in the 2027 file', () => {
    const key = (n: string) => n.toLowerCase().replace(/[^a-z]/g, '');
    const names = [...Object.values(newLeague().players).map((p) => key(p.name)), ...NEWCOMERS.players.map((p) => key(p.name)), ...INDIAN_ADDITIONS.players.map((p) => key(p.name)), ...YOUTH.map(p => key(p.name))];
    expect(new Set(names).size).toBe(names.length);
  });
  it('shows the exact purse before locking, then charges it once', () => {
    expect(isMegaSeason(off.rules, 2028)).toBe(true);
    const retain = squadOf(off, 'MI').slice(0, 3).map((p) => p.id);
    const d = setDecisions(off, { retain, release: [] });
    const seen = purseEffect(d, 'MI', d.decisions);
    expect(seen.after).toBe(capFor(off.rules, 2028) - 1800 - 1400 - 1100);
    const ready = lockAndDraft(d);
    expect(ready.teams.MI!.purse).toBe(seen.after);
    expect(ready.auction!.setup.teams.find((t) => t.id === 'MI')!.purse).toBe(seen.after);
    expect(squadOf(ready, 'MI').reduce((s, p) => s + p.contract!.salary, 0)).toBe(4300);
    expect(() => lockDecisions(ready)).toThrow(/already locked/);
  });
  it('enforces the retention limit and own-squad rule', () => {
    const many = squadOf(off, 'MI').slice(0, 7).map((p) => p.id);
    expect(() => lockDecisions(setDecisions(off, { retain: many, release: [] }))).toThrow(/6 players at most/);
    expect(() => lockDecisions(setDecisions(off, { retain: [squadOf(off, 'RR')[0]!.id], release: [] }))).toThrow(/your own squad/);
  });
  it('puts every other active player in the mega pool, and nobody retained or retired', () => {
    const ready = lockAndDraft(setDecisions(off, suggestDecisions(off, 'MI').decisions));
    const pool = new Set(ready.auction!.setup.order.map((o) => o.playerId));
    for (const p of Object.values(ready.players)) expect(pool.has(p.id)).toBe(p.retired === null && p.contract === null);
    expect(ready.auction!.kind).toBe('mega');
    for (const t of TEAM_IDS) expect(squadOf(ready, t).length).toBeLessThanOrEqual(6);
  });
  it('gives rivals different styles and readable reasons', () => {
    const ready = lockAndDraft(off);
    expect(new Set(Object.values(ready.teams).map((t) => t.style)).size).toBe(4);
    expect(ready.notes).toHaveLength(11); // nine rivals and two new teams
    const s = runAuction(ready);
    const sale = s.history.find((h) => h.teamId && h.price! > 500)!;
    expect(explainSale(ready, s, sale)).toMatch(new RegExp(`^${sale.teamId} \\(.+\\): .+\\.$`));
  });
  it('carries mini-auction squads over except releases, retirements and expired deals', () => {
    let l = playSeason(finishAuction(lockAndDraft(off), runAuction(lockAndDraft(off))));
    const before = squadOf(l, 'MI').map((p) => p.id);
    l = beginOffseason(l);
    expect(isMegaSeason(l.rules, 2029)).toBe(false);
    const drop = squadOf(l, 'MI')[0]!;
    const was = purseEffect(l, 'MI', { retain: [], release: [] });
    l = setDecisions(l, { retain: [], release: [drop.id] });
    expect(purseEffect(l, 'MI', l.decisions).after).toBe(was.after + drop.contract!.salary);
    const ready = lockDecisions(l);
    const gone = new Set(ready.transactions.filter((t) => t.season === 2029 && t.teamId === 'MI' && ['released', 'retired', 'expired'].includes(t.type)).map((t) => t.playerId));
    expect(squadOf(ready, 'MI').map((p) => p.id).sort()).toEqual(before.filter((id) => !gone.has(id)).sort());
    expect(gone.has(drop.id)).toBe(true);
  });
});

describe('the long run', () => {
  for (const seed of ['run-1', 'run-2', 'run-3']) {
    it(`stays lawful through 2039 as the league grows to 14 teams (${seed})`, () => {
      const ages = new Map<string, number>();
      const end = playTo(2039, newLeague(seed, 'RCB'), (l) => {
        expect(leagueProblems(l)).toEqual([]);
        if (l.phase !== 'recap') return;
        for (const p of Object.values(l.players)) if (p.retired === null) { const a = ages.get(p.id); if (a !== undefined) expect(p.age).toBe(a + 1); ages.set(p.id, p.age); }
        reload(l);
      });
      expect(end.history.map((h) => h.season)).toEqual([2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034, 2035, 2036, 2037, 2038, 2039]);
      expect(end.history.map((h) => h.table.length)).toEqual([10, 12, 12, 12, 14, 14, 14, 14, 14, 14, 14, 14, 14]);
      for (const h of end.history) {
        const count = h.table.length === 10 ? 14 : h.table.length === 12 ? 16 : 18;
        expect(h.table.every(row => row.played === count)).toBe(true);
        expect(h.playoffs).toHaveLength(h.table.length === 10 ? 4 : 5);
      }
      const bought = (y: number) => end.transactions.filter((t) => t.season === y && t.type === 'retained').length;
      const real = new Set([...Object.keys(newLeague(seed).players), ...NEWCOMERS.players.map((p) => p.id), ...INDIAN_ADDITIONS.players.map((p) => p.id), ...YOUTH.map(p=>p.id)]);
      expect(Object.keys(end.players).filter((id) => !real.has(id))).toEqual([]); // nobody is invented, ever
      expect(() => beginOffseason(end)).toThrow(/last season/);
      expect(bought(2028)).toBeGreaterThan(0); expect(bought(2031)).toBeGreaterThan(0);
      expect(bought(2029) + bought(2030)).toBe(0);
      const kohli = end.players['ipl27-retained-viratkohli']!;
      expect(kohli.seasons.length).toBeGreaterThan(0);
      expect(new Set(kohli.seasons.map((s) => s.season)).size).toBe(kohli.seasons.length);
    }, 120_000);
  }
  it('copes with an owner who never bids: squads are still filled lawfully', () => {
    let l = newLeague('idle', 'KKR');
    for (let i = 0; i < 2; i++) {
      l = finishAuction(l, runAuction(l, ['KKR']));
      expect(leagueProblems(l)).toEqual([]);
      expect(squadOf(l, 'KKR').length).toBeGreaterThanOrEqual(18);
      expect(table(l)).toHaveLength(10 + 2 * i);
      l = playSeason(l);
      l = lockAndDraft(beginOffseason(l));
    }
    expect(l.notes.every((n) => n.teamId !== 'KKR')).toBe(true);
  }, 30_000);
});

describe('saves', () => {
  const l = playSeason(season27(newLeague('save')));
  it('round-trips an export, with a live auction', () => {
    const a = toAuction(l), live = pause(openAuction(a), 500);
    const r = readExport(makeExport(a, live, '2027-01-01'));
    expect(r.ok && r.league).toEqual(a);
    expect(r.ok && r.live).toEqual(live);
  });
  it('refuses broken, foreign and tampered files with a reason', () => {
    const bad = (f: (x: League) => void) => { const x = structuredClone(l); f(x); const r = openSave(x); return r.ok ? 'opened' : r.message; };
    expect(readExport('{nope')).toMatchObject({ ok: false });
    expect(readExport('{"app":"other"}')).toMatchObject({ ok: false });
    expect(bad((x) => { x.teams.MI!.purse = 99999; })).toMatch(/more salary and purse/);
    expect(bad((x) => { (x.teams.MI as { purse: unknown }).purse = 10.5; })).toMatch(/damaged at teams\.MI\.purse/);
    expect(bad((x) => { const p = Object.values(x.players).find((y) => y.contract)!; p.retired = 2027; })).toMatch(/retired but still/);
    expect(bad((x) => { x.fixtures[0]!.result!.innings[0].runs += 1; })).toMatch(/does not add up/);
    expect(bad((x) => { delete x.players[Object.keys(x.players)[0]!]; })).toMatch(/unknown player/);
  });
  it('never resets a newer save, and upgrades an older one step by step', () => {
    expect(openSave({ ...l, schema: 99 })).toMatchObject({ ok: false, reason: 'newer' });
    const old = { ...structuredClone(l), schema: 0, title: l.name } as Record<string, unknown>;
    delete old.name;
    expect(openSave(old)).toMatchObject({ ok: false, reason: 'damaged' });
    const frozen = JSON.stringify(old);
    const up = openSave(old, { ...MIGRATIONS, 0: ({ title, ...rest }) => ({ ...rest, name: title }) });
    expect(up).toMatchObject({ ok: true, upgraded: true });
    expect(up.ok && up.league.history).toEqual(l.history);
    expect(JSON.stringify(old)).toBe(frozen);
  });
  it('keeps its own copy of the rules and checks edited ones', () => {
    const rules = structuredClone(DEFAULT_RULES);
    rules.auctionCycle = { firstMegaSeason: 2029, megaEverySeasons: 2 };
    const c = createLeague({ id: 'c', name: 'c', seed: 'c', userTeam: 'GT', rules });
    expect([2028, 2029, 2030, 2031].map((y) => isMegaSeason(c.rules, y))).toEqual([false, true, false, true]);
    expect(leagueProblems(playTo(2029, c))).toEqual([]);
    expect(rulesProblems({ ...DEFAULT_RULES, retention: { ...DEFAULT_RULES.retention, rightToMatch: true } })).toEqual([]);
    expect(rulesProblems({ ...DEFAULT_RULES, retention: { ...DEFAULT_RULES.retention, maxPlayers: 9 } }).join()).toMatch(/needs a cost/);
  }, 30_000);
});

it('keeps the standalone auction free of dynasty limits', () => {
  const s = createAuction({ seed: 'x', pace: 'quick', breaks: false, now: 0 });
  expect(s.limits).toMatchObject({ minSquad: 0, minFillCost: 0 });
});

it('still opens standalone games saved before dynasty existed', () => {
  const now = createAuction({ seed: 'x', pace: 'quick', breaks: false, now: 0 });
  const { limits: _l, ...rest } = structuredClone(now);
  const old = { ...rest, order: now.order.map(({ playerId, setId }) => ({ playerId, setId })), lot: (({ basePrice: _b, overseas: _o, ...lot }) => lot)(now.lot!) };
  expect(upgradeAuctionState(old as never)).toEqual(now);
});
