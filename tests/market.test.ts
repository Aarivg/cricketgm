import { describe, expect, it } from 'vitest';
import { EXPANSION_IDS, TEAM_IDS } from '../shared/data.ts';
import { RECALL_SET, advance, createAuction, settle } from '../shared/engine.ts';
import { playInstantly } from '../shared/runner.ts';
import { draftDone, draftNext, finishAuction, beginOffseason, finishDraft, joiningIn, lockDecisions, setDecisions, suggestDecisions, teamIds } from '../shared/dynasty/league.ts';
import { overall } from '../shared/dynasty/lineup.ts';
import { marketPrice, ownerValuation, squadNeeds, squadOf } from '../shared/dynasty/owners.ts';
import { DEFAULT_RULES, capFor, rulesProblems } from '../shared/dynasty/rules.ts';
import { leagueProblems, openLiveAuction, openSave } from '../shared/dynasty/save.ts';
import { makeSchedule } from '../shared/dynasty/season.ts';
import type { League } from '../shared/dynasty/types.ts';
import type { AuctionState } from '../shared/types.ts';
import { newLeague, openAuction, playSeason, runAuction, toAuction } from './dynasty-helpers.ts';

const rating = (l: League, id: string) => overall(l.players[id]!);
const prices = (s: AuctionState) => new Map(s.history.filter((h) => h.teamId).map((h) => [h.playerId, h.price!]));
const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1]!;

describe('prices and demand in the real 2027 auction', () => {
  const runs = Array.from({ length: 10 }, (_, i) => { const l = newLeague(`market-${i}`, TEAM_IDS[i]!); return { l, s: runAuction(l) }; });
  const band = (lo: number, hi: number) => runs.flatMap(({ l, s }) => [...prices(s)].filter(([id]) => rating(l, id) >= lo && rating(l, id) <= hi).map(([, x]) => x));

  it('sells several players above 15 crore in every auction, and rarely one past 20', () => {
    const tops = runs.map(({ s }) => [...prices(s).values()].sort((a, b) => b - a));
    for (const t of tops) expect(t.filter((x) => x > 1500).length).toBeGreaterThanOrEqual(2);
    expect(tops.reduce((n, t) => n + t.filter((x) => x > 1500).length, 0) / tops.length).toBeGreaterThanOrEqual(3);
    expect(tops.filter((t) => t[0]! > 2000).length).toBeLessThanOrEqual(4);
    expect(Math.max(...tops.map((t) => t[0]!))).toBeLessThan(2800);
  });
  it('puts each tier in its own range', () => {
    expect(median(band(80, 99))).toBeGreaterThanOrEqual(1200);
    expect(median(band(80, 99))).toBeLessThanOrEqual(2000);
    expect(median(band(77, 79))).toBeGreaterThanOrEqual(400);
    expect(median(band(77, 79))).toBeLessThanOrEqual(1100);
    expect(median(band(70, 73))).toBeLessThanOrEqual(200);
    expect(median(band(0, 69))).toBeLessThanOrEqual(60);
  });
  it('leaves nobody rated 77 or more unsold', () => {
    for (const { l, s } of runs) expect(l.auction!.setup.order.filter((o) => rating(l, o.playerId) >= 77 && !prices(s).has(o.playerId)).map((o) => l.players[o.playerId]!.name)).toEqual([]);
  });
  it('never breaks a purse, squad or overseas limit', () => {
    for (const { l, s } of runs) {
      for (const t of Object.values(s.teams)) {
        expect(t.purse).toBeGreaterThanOrEqual(0);
        expect(t.squadCount).toBeGreaterThanOrEqual(18); expect(t.squadCount).toBeLessThanOrEqual(25);
        expect(t.overseasCount).toBeLessThanOrEqual(8);
      }
      expect(leagueProblems(finishAuction(l, s))).toEqual([]);
    }
  });
  it('varies prices between auctions while the same stars stay expensive', () => {
    const hetmyer = runs.map(({ l, s }) => prices(s).get(Object.values(l.players).find((p) => p.name === 'Shimron Hetmyer')!.id)!);
    expect(new Set(hetmyer).size).toBeGreaterThan(2);
    expect(Math.min(...hetmyer)).toBeGreaterThanOrEqual(1000);
  });
  it('when your team buys nobody, only runs out of players to sell where the overseas places run out', () => {
    for (const me of ['GT', 'MI', 'RCB', 'DC']) {
      const l = newLeague(`quiet-${me}`, me), s = runAuction(l, [me]);
      const good = l.auction!.setup.order.filter((o) => o.overseas && rating(l, o.playerId) >= 77).length;
      const room = teamIds(l).filter((t) => t !== me).reduce((n, t) => n + 8 - squadOf(l, t).filter((p) => p.overseas).length, 0);
      const missed = l.auction!.setup.order.filter((o) => rating(l, o.playerId) >= 77 && !prices(s).has(o.playerId)).length;
      expect(missed).toBe(Math.max(0, good - room));
    }
  });
});

describe('star prices from one auction to the next', () => {
  const runs = Array.from({ length: 24 }, (_, i) => { const l = newLeague(`band-${i}`, TEAM_IDS[i % 10]!); return { l, s: runAuction(l) }; });
  const byStar = new Map<string, number[]>();
  for (const { l, s } of runs) for (const [id, price] of prices(s)) if (rating(l, id) >= 80) byStar.set(l.players[id]!.name, [...(byStar.get(l.players[id]!.name) ?? []), price]);
  const at = (a: number[], q: number) => [...a].sort((x, y) => x - y)[Math.floor(q * (a.length - 1))]!;

  it('keep each star in a band around his own usual price', () => {
    const loose: string[] = [];
    for (const [name, a] of byStar) {
      const m = median(a);
      // Half the time within a quarter of his usual price, nearly always within half of it.
      if (at(a, 0.25) < 0.75 * m || at(a, 0.75) > 1.25 * m || at(a, 0.1) < 0.5 * m) loose.push(name);
    }
    expect(loose).toEqual([]); // with the best called first, no star is left to a lone bidder at the end
  });
  it('anchor every star to his rating, wherever he comes in the list', () => {
    const all = [...byStar.values()].map(median), m = median(all);
    for (const x of all) { expect(x).toBeGreaterThan(0.6 * m); expect(x).toBeLessThan(1.6 * m); }
    expect(Math.min(...byStar.get('Daryl Mitchell')!)).toBeGreaterThanOrEqual(800); // second-last star, once as low as ₹2 Cr
  });
});

describe('the middle of the market', () => {
  it('sells nearly every domestic player rated 70 to 76 in 2027, where the overseas limit allows nothing more', () => {
    let came = 0, sold = 0;
    for (let i = 0; i < 8; i++) {
      const l = newLeague(`mid-${i}`, TEAM_IDS[i]!), got = prices(runAuction(l));
      for (const o of l.auction!.setup.order) if (!o.overseas && rating(l, o.playerId) >= 70 && rating(l, o.playerId) <= 76) { came++; if (got.has(o.playerId)) sold++; }
    }
    expect(sold / came).toBeGreaterThan(0.95);
  });
  it('moves useful depth players in later auctions at fair prices, and keeps everyone outside a war under the ceiling', () => {
    let l = newLeague('mid-later', 'RR');
    l = toAuction(playSeason(finishAuction(l, runAuction(l))));
    expect(l.auction!.kind).toBe('mega');
    const s = runAuction(l), got = prices(s);
    const band = (lo: number, hi: number) => l.auction!.setup.order.filter((o) => rating(l, o.playerId) >= lo && rating(l, o.playerId) <= hi);
    const rate = (lo: number, hi: number) => band(lo, hi).filter((o) => got.has(o.playerId)).length / band(lo, hi).length;
    expect(rate(74, 76)).toBeGreaterThan(0.9);
    expect(rate(70, 73)).toBeGreaterThan(0.7);
    const paid = (lo: number, hi: number) => median(band(lo, hi).filter((o) => got.has(o.playerId)).map((o) => got.get(o.playerId)!));
    // Fair: above the minimum, well below the stars.
    expect(paid(74, 76)).toBeGreaterThan(150); expect(paid(74, 76)).toBeLessThan(1100);
    expect(paid(70, 73)).toBeGreaterThan(40); expect(paid(70, 73)).toBeLessThan(500);
    const war = s.history.filter((h) => h.price! > DEFAULT_RULES.pricing.ceilingLakh);
    expect(war.length).toBeLessThanOrEqual(1);
  }, 60_000);
});

describe('bidding wars', () => {
  const tops = Array.from({ length: 40 }, (_, i) => {
    const l = newLeague(`war-${i}`, TEAM_IDS[i % 10]!), s = runAuction(l);
    const best = s.history.filter((h) => h.teamId).sort((a, b) => b.price! - a.price!)[0]!;
    return { l, s, best };
  });
  it('now and then take a superstar to between 24 and 27 crore, and never further', () => {
    const wars = tops.filter((x) => x.best.price! >= 2400);
    expect(wars.length).toBeGreaterThanOrEqual(2);
    expect(wars.length).toBeLessThanOrEqual(10);
    for (const x of tops) expect(x.best.price!).toBeLessThanOrEqual(2700);
    // Without a war nobody gets near that: the ceiling is for wars alone.
    for (const x of tops.filter((y) => y.best.price! < 2400)) expect(x.best.price!).toBeLessThanOrEqual(DEFAULT_RULES.pricing.ceilingLakh);
    for (const x of wars) expect(overall(x.l.players[x.best.playerId]!)).toBeGreaterThanOrEqual(82);
  });
  it('break no purse or squad rule, and are the same for the same seed', () => {
    for (const { s } of tops) for (const t of Object.values(s.teams)) { expect(t.purse).toBeGreaterThanOrEqual(0); expect(t.squadCount).toBeGreaterThanOrEqual(18); }
    const again = tops.find((x) => x.best.price! >= 2400)!;
    expect(runAuction(again.l).history).toEqual(again.s.history);
  });
});

describe('what an owner will pay', () => {
  it('rises steeply with rating and levels off at the top', () => {
    const at = (r: number) => marketPrice(r, 80, DEFAULT_RULES);
    expect(at(80) / at(74)).toBeGreaterThan(4);
    expect(at(90) - at(88)).toBeLessThan(at(82) - at(80));
  });
  it('is more for the last good player in a role than for the same player with others to come', () => {
    const l = newLeague('scarce', 'CSK'), s = openAuction(l);
    const spin = s.order.filter((o) => l.players[o.playerId]!.role === 'SPIN').sort((a, b) => rating(l, b.playerId) - rating(l, a.playerId));
    const star = spin.find((o) => rating(l, o.playerId) === 70)!; // well short of any team's spending cap
    const put = (order: typeof s.order): AuctionState => ({ ...s, order, lot: { ...s.lot!, ...star, index: 0, id: 'L1' } });
    const rest = s.order.filter((o) => o !== star), alone = rest.filter((o) => l.players[o.playerId]!.role !== 'SPIN');
    // The same valuation object keeps the opening price curve, so only the supply of spinners differs.
    const v = ownerValuation(l);
    const many = v(put([star, ...rest]), 'SRH').limit;
    const last = v({ ...put([star, ...alone]), history: [{ lotIndex: 0, playerId: 'x', setId: 'x', status: 'unsold', teamId: null, price: null, bidCount: 0 }] }, 'SRH').limit;
    expect(last).toBeGreaterThan(many * 1.1);
  });
});

describe('the accelerated round', () => {
  const l = newLeague('recall', 'CSK');
  /** Nobody bids at all until the list runs out. */
  const silent = playInstantly(openAuction(l), [], (x) => x.lot!.setId === RECALL_SET, 0);
  it('calls back the best unsold players once, best first', () => {
    const again = silent.order.slice(l.auction!.setup.order.length);
    expect(again).toHaveLength(10);
    expect(again.length).toBeLessThanOrEqual(DEFAULT_RULES.pricing.recallMax);
    const r = again.map((o) => rating(l, o.playerId));
    expect(r).toEqual([...r].sort((a, b) => b - a));
    expect(Math.min(...r)).toBeGreaterThanOrEqual(DEFAULT_RULES.pricing.recallFrom);
    const end = playInstantly(silent, [], () => false, 0);
    expect(end.phase).toBe('complete');
    expect(end.order).toHaveLength(silent.order.length);
  });
  it('sells every recalled good player some team needs and can afford, near his base price', () => {
    for (const seed of ['acc-1', 'acc-2', 'acc-3', 'acc-4', 'acc-5']) {
      const lg = newLeague(seed, 'MI'), s = runAuction(lg);
      const sold = new Map(s.history.filter((h) => h.teamId).map((h) => [h.playerId, h]));
      // Check demand for players who actually made the final ten.
      for (const o of s.order.filter(x => x.setId === RECALL_SET)) {
        const p = lg.players[o.playerId]!;
        if (overall(p) < DEFAULT_RULES.pricing.recallBuyFrom || sold.has(p.id)) continue;
        const buyers = Object.values(s.teams).filter((t) => t.squadCount < 25 && (!p.overseas || t.overseasCount < 8)
          && t.purse - Math.max(0, 18 - t.squadCount - 1) * lg.rules.squad.minFillCostLakh >= o.basePrice
          && squadNeeds([...squadOf(lg, t.id), ...t.bought.map((b) => lg.players[b.playerId]!)], p));
        expect(buyers.map((t) => `${p.name} could go to ${t.id}`)).toEqual([]);
      }
      for (const h of s.history.filter((x) => x.setId === RECALL_SET && x.teamId)) {
        expect(h.price!).toBeLessThanOrEqual(Math.floor(lg.players[h.playerId]!.basePrice * (1 + DEFAULT_RULES.pricing.recallLift)));
      }
    }
  });
  it('keeps the top ten available even if the only buyer passes with one spot left', () => {
    const setup = l.auction!.setup;
    const order = setup.order.filter(o => !o.overseas).slice(0, 15);
    const start = createAuction({ seed: 'one', pace: 'quick', breaks: false, now: 0 }, {
      ...setup, order, recall: order.map(o => o.playerId).reverse(),
      teams: [{...setup.teams[0]!, squadCount:24, purse:10000}],
    });
    const end = playInstantly(start, [], () => false, 0);
    const expected = [...order].reverse().sort((a,b) => rating(l,b.playerId) - rating(l,a.playerId)).slice(0,10);
    expect(end.order.slice(order.length)).toEqual(expected.map(o => ({...o,setId:RECALL_SET})));
  });
  it('goes cheaper than the first call', () => {
    const v = ownerValuation(l), s = openAuction(l);
    const p = s.order.find((o) => l.players[o.playerId]!.name === 'Avesh Khan')!; // dear enough to have room to fall, cheap enough that no spending cap applies
    const offers = (setId: string, lotIndex: number) => TEAM_IDS.map((t) => v({ ...s, lot: { ...s.lot!, ...p, setId, index: 0, id: `L${lotIndex}` } }, t).limit);
    const first = offers(p.setId, 1), back = offers(RECALL_SET, 2);
    expect(Math.max(...first)).toBeGreaterThan(1.5 * p.basePrice);
    expect(Math.max(...back)).toBeGreaterThanOrEqual(p.basePrice);
    expect(Math.max(...back)).toBeLessThan(Math.max(...first) * 0.8);
  });
  it('only calls players some team could still sign', () => {
    const order = l.auction!.setup.order.slice(0, 3);
    let s = createAuction({ seed: 'x', pace: 'quick', breaks: false, now: 0 }, { ...l.auction!.setup, order, recall: order.map((o) => o.playerId), teams: l.auction!.setup.teams.map((t) => ({ ...t, overseasCount: 8 })) });
    while (s.phase !== 'complete' && s.lot!.index < 3) s = s.lot!.status === 'open' ? settle(s, s.lot!.deadline) : advance(s, s.lot!.deadline);
    expect(s.order.slice(3).every((o) => !o.overseas)).toBe(true);
  });
  it('updates a saved first pass but preserves an older final round already in progress', () => {
    const old = structuredClone(l);
    const setup = old.auction!.setup;
    old.rules.pricing.recallMax = setup.limits.maxRecall = 40;
    old.rules.pricing.recallFrom = 70;
    setup.recall = setup.recall!.filter(id => rating(old,id) >= 70);
    for (const o of setup.order) delete o.recallRating;
    const saved = openSave(old);
    if (!saved.ok) throw new Error(saved.message);
    const first = openLiveAuction(saved.league, openAuction(old))!;
    expect(first.limits.maxRecall).toBe(10);
    expect(first.recall).toHaveLength(setup.order.length);
    const final = playInstantly(openAuction(old), [], x => x.lot!.setId === RECALL_SET, 0);
    expect(final.order.length).toBeGreaterThan(setup.order.length + 10);
    expect(openLiveAuction(saved.league, final)?.order).toEqual(final.order);
  });
  it('survives a reload, and rejects a tampered running order', () => {
    const copy = JSON.parse(JSON.stringify(silent));
    expect(openLiveAuction(l, copy)).toEqual(silent);
    expect(openLiveAuction(l, { ...copy, order: [...copy.order, copy.order[0]] })).toBeNull();
  });
  it('plays out the same after a reload part-way through it', () => {
    const l2 = newLeague('late-reload', 'DC'), whole = runAuction(l2, ['DC']);
    const ai = TEAM_IDS.filter((t) => t !== 'DC'), own = () => { const v = ownerValuation(l2, () => ['DC']); return (s: AuctionState, t: string) => v(s, t).limit; };
    const at = playInstantly(openAuction(l2), ai, (x) => x.lot!.setId === RECALL_SET && x.lot!.index === l2.auction!.setup.order.length + 1, 0, own());
    expect(at.phase).toBe('live');
    const end = playInstantly(openLiveAuction(l2, JSON.parse(JSON.stringify(at)))!, ai, () => false, 0, own());
    expect(end.history).toEqual(whole.history);
  });
  it('is added to an auction that was saved before it existed', () => {
    const { recall: _r, ...old } = openAuction(l);
    expect(openLiveAuction(l, JSON.parse(JSON.stringify(old)))?.recall).toEqual(l.auction!.setup.recall);
  });
});

describe('expansion', () => {
  let l = newLeague('grow', 'CSK');
  l = beginOffseason(playSeason(finishAuction(l, runAuction(l))));
  const draft = lockDecisions(setDecisions(l, suggestDecisions(l, 'CSK').decisions));

  it('brings two teams in for 2028 and two more at the next mega auction', () => {
    expect(teamIds(l)).toEqual([...TEAM_IDS]);
    expect(joiningIn(l.rules, l.teams, 2028)).toEqual(['GUW', 'IDR']);
    expect(joiningIn(l.rules, draft.teams, 2029)).toBeNull();
    expect(joiningIn(l.rules, draft.teams, 2031)).toEqual(['RNC', 'VZG']);
    expect(teamIds(draft)).toHaveLength(12);
    expect(draft.phase).toBe('draft');
  });
  it('drafts in snake order from released players, within its limits, and charges each pick', () => {
    let d = draft;
    while (!draftDone(d)) { d = draftNext(d); expect(leagueProblems(d)).toEqual([]); }
    expect(() => draftNext(d)).toThrow(/finished/);
    const x = d.rules.expansion, [a, b] = d.draft!.teams;
    expect(d.draft!.order.slice(0, 5)).toEqual([a, b, b, a, a]);
    const got = d.draft!.picks.filter((p) => p.playerId);
    const from = new Map<string, number>();
    for (const p of got) from.set(p.from!, (from.get(p.from!) ?? 0) + 1);
    expect(Math.max(...from.values())).toBeLessThanOrEqual(x.maxFromOneTeam);
    const retained = new Set(d.transactions.filter((t) => t.season === 2028 && t.type === 'retained').map((t) => t.playerId));
    for (const t of d.draft!.teams) {
      const squad = squadOf(d, t);
      expect(squad.length).toBeGreaterThanOrEqual(x.minPicks);
      expect(squad.filter((p) => p.overseas).length).toBeLessThanOrEqual(x.maxOverseas);
      expect(squad.every((p) => !retained.has(p.id))).toBe(true);
      expect(d.teams[t]!.purse).toBe(capFor(d.rules, 2028) - squad.reduce((n, p) => n + p.contract!.salary, 0));
    }
    const open = finishDraft(d);
    expect(open.phase).toBe('auction');
    // Later auctions call the best first too.
    const called = open.auction!.setup.order.map((o) => overall(open.players[o.playerId]!));
    expect(called).toEqual([...called].sort((a, b) => b - a));
    const pool = new Set(open.auction!.setup.order.map((o) => o.playerId));
    expect(got.some((p) => pool.has(p.playerId!))).toBe(false);
    expect(open.auction!.setup.teams).toHaveLength(12);
  });
  it('gives the same draft for the same seed, one pick at a time or all at once, and through a reload', () => {
    let d = draftNext(draft);
    const saved = openSave(JSON.parse(JSON.stringify(d)));
    expect(saved.ok && saved.league).toEqual(d);
    while (!draftDone(d)) d = draftNext(d);
    expect(finishDraft(d).auction).toEqual(finishDraft(draft).auction);
  });
  it.each([[10, 14, 70], [12, 16, 96], [14, 18, 126]] as const)('balances %i teams over %i rounds and %i fixtures', (n, rounds, total) => {
    const ids = [...TEAM_IDS, ...EXPANSION_IDS].slice(0, n);
    for (const seed of ['a', 'b', 'c']) {
      const fx = makeSchedule(ids, 2031, seed, DEFAULT_RULES);
      expect(fx).toHaveLength(total);
      expect(new Set(fx.map(f => f.id)).size).toBe(total);
      for (const t of ids) {
        const home = fx.filter(f => f.home === t).map(f => f.away);
        const away = fx.filter(f => f.away === t).map(f => f.home);
        expect(home).toHaveLength(rounds / 2);
        expect(away).toHaveLength(rounds / 2);
        expect(new Set([...home, ...away])).toEqual(new Set(ids.filter(id => id !== t)));
        expect(home.filter(id => away.includes(id))).toHaveLength(5);
        if (n > 10) {
          const dates = fx.filter(f => f.home === t || f.away === t).map(f => Date.parse(f.date));
          expect(dates.slice(1).every((date, i) => date - dates[i]! >= 2 * 86_400_000)).toBe(true);
        }
      }
      for (let r = 1; r <= rounds; r++) expect(new Set(fx.filter((f) => f.round === r).flatMap((f) => [f.home, f.away])).size).toBe(n);
      expect(new Set(fx.map((f) => `${f.home}>${f.away}`)).size).toBe(fx.length);
      const dates = fx.map(f => f.date);
      expect(dates).toEqual([...dates].sort());
      expect(dates.at(-1)! <= '2031-06-01').toBe(true);
      for (const day of new Set(dates)) expect(dates.filter(d => d === day).length).toBeLessThanOrEqual(2);
    }
  });
  it('can be switched off, and refuses an uneven league', () => {
    const rules = { ...DEFAULT_RULES, expansion: { ...DEFAULT_RULES.expansion, waves: [] } };
    expect(rulesProblems(rules)).toEqual([]);
    expect(joiningIn(rules, l.teams, 2028)).toBeNull();
    expect(rulesProblems({ ...rules, expansion: { ...rules.expansion, waves: [{ season: 2028, teams: ['GUW'] }] } }).join()).toMatch(/even number/);
  });
  it('joins a dynasty saved before expansion existed at its next mega auction', () => {
    const { draft: _d, ...rest } = l;
    const { pricing: _p, expansion: _e, finalSeason: _f, newcomers: _n, ...rules } = l.rules;
    const r = openSave(JSON.parse(JSON.stringify({ ...rest, schema: 2, rules })));
    expect(r.ok && joiningIn(r.league.rules, r.league.teams, 2028)).toEqual(['GUW', 'IDR']);
  });
});
