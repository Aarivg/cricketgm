import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chooseAiMove } from '../shared/ai.ts';
import { RULES, TEAM_IDS } from '../shared/data.ts';
import { RECALL_SET, advance, nextBid, placeBid, quieten, settle, updatePaceForHumans } from '../shared/engine.ts';
import { AuctionRunner } from '../shared/runner.ts';
import { overall } from '../shared/dynasty/lineup.ts';
import { ownerValuation, paceOf, squadOf, type Plan } from '../shared/dynasty/owners.ts';
import { DEFAULT_RULES } from '../shared/dynasty/rules.ts';
import { MIGRATIONS, leagueProblems, openSave } from '../shared/dynasty/save.ts';
import { finishAuction } from '../shared/dynasty/league.ts';
import type { League } from '../shared/dynasty/types.ts';
import type { AuctionState } from '../shared/types.ts';
import { newLeague, openAuction, playSeason, runAuction, toAuction } from './dynasty-helpers.ts';

const ME = 'CSK', AI = TEAM_IDS.filter((t) => t !== ME);
interface Sale { index: number; teamId: string; rating: number; plan: Plan; mustFill: boolean; recall: boolean }
interface Run { end: AuctionState; bids: { index: number; teamId: string }[]; sales: Sale[]; atThird: AuctionState[] }

/** Plays the AI teams through a whole auction with the user sitting out, checking limits after every bid. */
function play(l: League): Run {
  const v = ownerValuation(l);
  let s = openAuction(l), now = 0;
  const out: Run = { end: s, bids: [], sales: [], atThird: [] };
  while (s.phase !== 'complete') {
    const lot = s.lot!;
    if (lot.status === 'open' && !lot.bids.length && lot.index === Math.floor((s.order.length * (out.atThird.length + 1)) / 3)) out.atThird.push(s);
    const m = lot.status === 'open' ? chooseAiMove(s, AI, (a, t) => v(a, t).limit) : null;
    if (m) {
      const r = placeBid({ ...s, processed: {} }, m, now);
      expect(r.outcome.ok).toBe(true);
      out.bids.push({ index: lot.index, teamId: m.teamId });
      s = r.state;
      continue;
    }
    now = lot.deadline;
    if (lot.status === 'open') {
      const win = lot.bids.at(-1);
      if (win) out.sales.push({ index: lot.index, teamId: win.teamId, rating: overall(l.players[lot.playerId]!), plan: v.plan(s, win.teamId), recall: lot.setId === RECALL_SET, mustFill: s.teams[win.teamId]!.squadCount < s.limits.minSquad });
      s = settle(s, now);
      for (const t of Object.values(s.teams)) {
        expect(t.purse).toBeGreaterThanOrEqual(0);
        expect(t.squadCount).toBeLessThanOrEqual(25);
        expect(t.overseasCount).toBeLessThanOrEqual(8);
      }
    } else s = advance(s, now);
  }
  return { ...out, end: s };
}

describe('AI pacing on the real 2027 pool', () => {
  const seeds = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];
  const runs = seeds.map((seed) => { const l = newLeague(seed, ME); return { l, r: play(l) }; });

  it('keeps several teams bidding in every third, with money and places left for the last', () => {
    for (const { r } of runs) {
      const n = r.end.order.length;
      for (const [lo, hi, min] of [[0, n / 3, 7], [n / 3, (2 * n) / 3, 4], [(2 * n) / 3, n, 4]] as const) {
        expect(new Set(r.bids.filter((b) => b.index >= lo && b.index < hi).map((b) => b.teamId)).size).toBeGreaterThanOrEqual(min);
      }
      const late = r.atThird[1]!;
      expect(AI.filter((t) => late.teams[t]!.squadCount < 25 && late.teams[t]!.purse >= 200).length).toBeGreaterThanOrEqual(7);
      const lateSales = r.sales.filter((x) => x.index >= (2 * n) / 3);
      expect(lateSales.length).toBeGreaterThanOrEqual(6);
      expect(lateSales.reduce((t, x) => t + x.rating, 0) / lateSales.length).toBeGreaterThan(69);
    }
  });
  it('holds about two places and part of the purse for teams that start with four or more open', () => {
    let held = 0, all = 0, money = 0;
    for (const { l, r } of runs) for (const t of AI) {
      if (25 - squadOf(l, t).length < 4) continue;
      const s = r.atThird[0]!.teams[t]!;
      all++;
      if (25 - s.squadCount >= 2) held++;
      money += s.purse / l.teams[t]!.purse;
    }
    expect(held / all).toBeGreaterThan(0.85);
    expect(money / all).toBeGreaterThan(0.33);
  });
  it('buys only shortlisted fits, last options, accelerated-round bargains, or players needed for a legal squad', () => {
    for (const { r } of runs) for (const x of r.sales) {
      expect(x.plan.rank > 0 || x.mustFill || x.recall || x.rating >= 77).toBe(true);
      expect(x.rating).toBeGreaterThanOrEqual(58);
    }
  });
  it('lets teams finish short of 25 and leaves unwanted players unsold', () => {
    for (const { r } of runs) {
      expect(AI.some((t) => r.end.teams[t]!.squadCount < 25)).toBe(true);
      expect(r.end.history.filter((h) => h.status === 'unsold').length).toBeGreaterThan(200);
    }
  });
  it('is seeded: same seed same auction, different seed different auction', () => {
    expect(play(newLeague('p1', ME)).end.history).toEqual(runs[0]!.r.end.history);
    expect(runs[1]!.r.end.history).not.toEqual(runs[0]!.r.end.history);
  });
  it('produces lawful squads that play on into later mega and mini auctions with late bids', () => {
    let l = runs[0]!.l;
    l = finishAuction(l, runAuction(l));
    for (const kind of ['mega', 'mini'] as const) {
      l = toAuction(playSeason(l));
      expect(l.auction!.kind).toBe(kind);
      const s = runAuction(l), n = s.order.length;
      if (kind === 'mega') expect(s.history.filter((h) => h.teamId && h.lotIndex >= (2 * n) / 3).length).toBeGreaterThan(10);
      expect(Object.values(s.teams).every((t) => t.squadCount >= 18)).toBe(true);
      l = finishAuction(l, s);
      expect(leagueProblems(l)).toEqual([]);
    }
  }, 30_000);
});

describe('reserves and shortlists', () => {
  it('give teams different timing, steady for one seed', () => {
    const of = (seed: string) => TEAM_IDS.map((t) => paceOf(DEFAULT_RULES, DEFAULT_RULES.teamStyles[t]!, 7, `${seed}|${t}`));
    const a = of('x');
    expect(of('x')).toEqual(a);
    expect(new Set(a.map((p) => p.from.toFixed(3))).size).toBe(10);
    expect(Math.max(...a.map((p) => p.purse)) - Math.min(...a.map((p) => p.purse))).toBeGreaterThan(0.08);
    for (const p of a) { expect(p.spots).toBeGreaterThanOrEqual(2); expect(p.to).toBeGreaterThan(p.from); }
    expect(paceOf(DEFAULT_RULES, 'win-now', 3, 'k').spots).toBe(1);
    expect(paceOf(DEFAULT_RULES, 'win-now', 1, 'k').spots).toBe(0);
  });
  it('release gradually and never rise again', () => {
    const l = newLeague('rel', ME), v = ownerValuation(l);
    let s = openAuction(l), now = 0;
    const spots: number[] = [], purse: number[] = [], at: number[] = [];
    while (s.phase !== 'complete') {
      const p = v.plan(s, 'KKR');
      if (s.lot!.status === 'open') { spots.push(p.holdSpots); purse.push(p.holdPurse); at.push(p.progress); }
      now = s.lot!.deadline;
      s = s.lot!.status === 'open' ? settle(s, now) : advance(s, now);
    }
    const down = (x: number[]) => x.every((n, i) => !i || n <= x[i - 1]!);
    expect(down(spots) && down(purse)).toBe(true);
    expect(at.every((n, i) => !i || n >= at[i - 1]! - 1e-9)).toBe(true);
    expect(spots[0]).toBeGreaterThanOrEqual(2);
    expect(new Set(purse).size).toBeGreaterThan(10);
    expect([spots.at(-1), purse.at(-1)]).toEqual([0, 0]);
  });
  /** Puts one team on its last held places in front of a chosen player, early in the auction. */
  const cornered = (l: League, teamId: string, playerId: string, order?: string[]) => {
    const s = openAuction(l);
    const o = order ? s.order.filter((x) => x.playerId === playerId || order.includes(x.playerId)) : s.order;
    const lot = o.find((x) => x.playerId === playerId)!;
    const rest = [lot, ...o.filter((x) => x !== lot)];
    return { ...s, order: rest, lot: { ...s.lot!, ...lot, index: 0, id: 'L1' }, teams: { ...s.teams, [teamId]: { ...s.teams[teamId]!, squadCount: 23 } } };
  };
  it('are broken for a rare fit, and kept for an ordinary one', () => {
    const l = newLeague('soft', ME);
    const best = [...l.auction!.setup.order].sort((a, b) => overall(l.players[b.playerId]!) - overall(l.players[a.playerId]!));
    // SRH has no spinner: the best one in the pool is worth breaking the reserve for.
    const star = best.find((x) => l.players[x.playerId]!.role === 'SPIN')!;
    const a = cornered(l, 'SRH', star.playerId), va = ownerValuation(l);
    expect(va.plan(a, 'SRH').holdSpots).toBeGreaterThanOrEqual(2);
    expect(va(a, 'SRH').limit).toBeGreaterThanOrEqual(star.basePrice);
    const plain = best.find((x) => { const p = l.players[x.playerId]!; return p.role === 'PACE' && !p.overseas && overall(p) === 70; })!;
    expect(ownerValuation(l)(cornered(l, 'SRH', plain.playerId), 'SRH').limit).toBe(0);
  });
  it('are broken for the last usable player in a thin role', () => {
    const l = newLeague('last', ME);
    const order = l.auction!.setup.order, role = (id: string) => l.players[id]!.role;
    const spin = order.find((x) => role(x.playerId) === 'SPIN' && overall(l.players[x.playerId]!) === 70)!.playerId;
    const noSpin = order.filter((x) => role(x.playerId) !== 'SPIN').map((x) => x.playerId);
    const v = ownerValuation(l), s = cornered(l, 'SRH', spin, noSpin);
    expect(v.plan(s, 'SRH').lastOption).toBe(true);
    expect(v(s, 'SRH').limit).toBeGreaterThan(0);
    expect(v(s, 'SRH').why[0]).toMatch(/last good spin bowler/);
  });
  it('pass on a player whose role is already covered', () => {
    const l = newLeague('dup', ME), v = ownerValuation(l);
    // RCB already has seven pace bowlers, so a middling one is no use to them at any price.
    const x = l.auction!.setup.order.find((o) => { const p = l.players[o.playerId]!; return p.role === 'PACE' && overall(p) < 70; })!;
    const s = cornered(l, 'GT', x.playerId);
    expect(v(s, 'RCB')).toEqual({ limit: 0, why: ['already covered'] });
  });
});

describe('lots nobody wants', () => {
  beforeEach(() => { vi.useFakeTimers({ now: 1_000_000 }); });
  afterEach(() => { vi.useRealTimers(); });
  const { standard } = RULES.paces;
  const start = (wanted: boolean, hurry = true) => {
    const l = newLeague('quiet', ME);
    const run = new AuctionRunner({ ...openAuction(l), lot: { ...openAuction(l).lot!, openedAt: Date.now(), deadline: Date.now() + standard.openMs } }, {
      now: () => Date.now(), humans: () => [ME], onChange: () => undefined, limitOf: () => (wanted ? 99999 : 0), mayHurry: () => hurry,
    });
    run.start();
    return run;
  };
  it('get a short clock and a quick exit', () => {
    const run = start(false);
    expect(run.state.lot).toMatchObject({ quiet: true, deadline: Date.now() + standard.quietMs });
    vi.advanceTimersByTime(standard.quietMs + 5);
    expect(run.state.history[0]!.status).toBe('unsold');
    vi.advanceTimersByTime(RULES.fastForward.settleMs + 5);
    expect(run.state.lot!.index).toBe(1);
    run.stop();
  });
  it('go back to a normal clock when the user bids', () => {
    const run = start(false);
    vi.advanceTimersByTime(standard.quietMs - 200);
    const bid = { teamId: ME, lotId: 'L1', amount: nextBid(run.state.lot!), requestId: 'me' };
    expect(run.bid(bid).ok).toBe(true);
    expect(run.state.lot!.deadline).toBe(Date.now() + standard.extendToMs);
    vi.advanceTimersByTime(standard.extendToMs + 5);
    expect(run.state.history[0]).toMatchObject({ status: 'sold', teamId: ME });
    run.stop();
  });
  it('are not hurried when a rival is keen, when the user starred the player, or twice', () => {
    for (const run of [start(true), start(false, false)]) { expect(run.state.lot!.quiet).toBeUndefined(); expect(run.state.lot!.deadline).toBe(1_000_000 + standard.openMs); run.stop(); }
    const s = openAuction(newLeague('q', ME)), q = quieten(s, 100);
    expect(quieten(q, 500)).toBe(q);
    expect(updatePaceForHumans(q, [ME], 100)).toBe(q);
  });
});

it('upgrades version 1 saves, which had no pacing, pricing or expansion rules, without touching anything else', () => {
  const now = newLeague('old');
  const { pacing: _p, pricing: _q, expansion: _e, finalSeason: _f, newcomers: _w, ...rules } = now.rules;
  const { recall: _r, limits: { maxRecall: _m, ...limits }, ...setup } = now.auction!.setup;
  const { RECALL: _n, ...setNames } = now.auction!.setNames;
  const { draft: _d, ...rest } = now;
  const old = JSON.parse(JSON.stringify({ ...rest, schema: 1, rules, auction: { ...now.auction!, setNames, setup: { ...setup, limits } } }));
  const r = openSave(old);
  expect(r).toMatchObject({ ok: true, upgraded: true });
  expect(r.ok && r.league).toEqual(JSON.parse(JSON.stringify(now)));
  expect(MIGRATIONS[1]).toBeTypeOf('function');
});
